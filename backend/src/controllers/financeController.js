import Expense, { EXPENSE_CATEGORIES } from '../models/Expense.js';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import Deal from '../models/Deal.js';
import { recordAudit } from '../services/auditService.js';

function getMonthRange(monthStr) {
  const now = new Date();
  const [y, m] = (monthStr || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
    .split('-')
    .map(Number);
  const start = new Date(y, m - 1, 1, 0, 0, 0, 0);
  const end = new Date(y, m, 0, 23, 59, 59, 999);
  return { start, end, label: `${y}-${String(m).padStart(2, '0')}` };
}

export async function getFinanceSummary(req, res, next) {
  try {
    const { start, end, label } = getMonthRange(req.query.month);

    const sixMonthsAgo = new Date(start);
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);

    const [
      monthlyIncomeAgg,
      monthlyExpenseAgg,
      expenseByCategory,
      outstandingDeals,
      inflowAgg,
      outflowAgg,
    ] = await Promise.all([
      Payment.aggregate([
        { $match: { paidAt: { $gte: start, $lte: end } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Expense.aggregate([
        { $match: { date: { $gte: start, $lte: end } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Expense.aggregate([
        { $match: { date: { $gte: start, $lte: end } } },
        { $group: { _id: '$category', total: { $sum: '$amount' } } },
        { $sort: { total: -1 } },
      ]),
      Deal.find({ remainingPayment: { $gt: 0 } })
        .populate('lead', 'name phone')
        .populate('executive', 'name')
        .sort({ remainingPayment: -1 })
        .limit(50),
      Payment.aggregate([
        { $match: { paidAt: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$paidAt' } },
            inflow: { $sum: '$amount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Expense.aggregate([
        { $match: { date: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
            outflow: { $sum: '$amount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const monthlyIncome = monthlyIncomeAgg[0]?.total || 0;
    const monthlyExpenses = monthlyExpenseAgg[0]?.total || 0;
    const netProfit = monthlyIncome - monthlyExpenses;
    const totalOutstanding = outstandingDeals.reduce((s, d) => s + d.remainingPayment, 0);

    const flowMap = new Map();
    for (const i of inflowAgg) flowMap.set(i._id, { month: i._id, inflow: i.inflow, outflow: 0 });
    for (const o of outflowAgg) {
      const curr = flowMap.get(o._id) || { month: o._id, inflow: 0, outflow: 0 };
      curr.outflow = o.outflow;
      flowMap.set(o._id, curr);
    }
    const cashFlow = Array.from(flowMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((c) => ({ ...c, net: c.inflow - c.outflow }));

    res.json({
      month: label,
      summary: {
        monthlyIncome,
        monthlyExpenses,
        netProfit,
        totalOutstanding,
      },
      expenseByCategory: expenseByCategory.map((e) => ({ category: e._id, total: e.total })),
      outstandingDeals,
      cashFlow,
    });
  } catch (err) {
    next(err);
  }
}

export async function listExpenses(req, res, next) {
  try {
    const { category, month, page = 1, limit = 30 } = req.query;
    const filter = {};
    if (category && category !== 'all') filter.category = category;
    if (month) {
      const { start, end } = getMonthRange(month);
      filter.date = { $gte: start, $lte: end };
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.min(200, Math.max(1, Number(limit)));

    const [expenses, total] = await Promise.all([
      Expense.find(filter)
        .populate('recordedBy', 'name')
        .sort({ date: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum),
      Expense.countDocuments(filter),
    ]);

    res.json({
      expenses,
      categories: EXPENSE_CATEGORIES,
      pagination: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    next(err);
  }
}

export async function createExpense(req, res, next) {
  try {
    const { title, category, amount, date, paymentMethod, vendor, notes } = req.body;
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ message: 'Valid expense amount is required' });
    }

    const expense = await Expense.create({
      title,
      category,
      amount: numAmount,
      date: date ? new Date(date) : new Date(),
      paymentMethod: paymentMethod || 'Bank Transfer',
      vendor: vendor || '',
      notes: notes || '',
      recordedBy: req.user._id,
    });

    await recordAudit({
      actor: req.user._id,
      action: 'EXPENSE_CREATE',
      entityType: 'Expense',
      entityId: expense._id,
      description: `Recorded ${category} expense "${title}" — ₹${numAmount}`,
      ipAddress: req.ip,
    });

    res.status(201).json({ expense });
  } catch (err) {
    next(err);
  }
}

export async function deleteExpense(req, res, next) {
  try {
    const exp = await Expense.findByIdAndDelete(req.params.id);
    if (!exp) return res.status(404).json({ message: 'Expense not found' });
    await recordAudit({
      actor: req.user._id,
      action: 'EXPENSE_DELETE',
      entityType: 'Expense',
      entityId: req.params.id,
      description: `Deleted expense "${exp.title}"`,
      ipAddress: req.ip,
    });
    res.json({ message: 'Expense deleted' });
  } catch (err) {
    next(err);
  }
}

export async function listInvoices(req, res, next) {
  try {
    const { type, status } = req.query;
    const filter = {};
    if (type && type !== 'all') filter.type = type;
    if (status && status !== 'all') filter.status = status;

    const invoices = await Invoice.find(filter)
      .populate('client', 'name companyName phone email')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({ invoices });
  } catch (err) {
    next(err);
  }
}

export async function createInvoice(req, res, next) {
  try {
    const { type = 'Invoice', clientId, dealId, items, taxRate = 18, dueDate, notes } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'At least one line item is required' });
    }

    // Server-side financial calculation & validation
    const normalizedItems = items.map((item) => {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const rate = Math.max(0, Number(item.rate) || 0);
      return {
        description: String(item.description || '').trim(),
        quantity: qty,
        rate,
        amount: Number((qty * rate).toFixed(2)),
      };
    });

    const subtotal = Number(normalizedItems.reduce((s, i) => s + i.amount, 0).toFixed(2));
    const safeTaxRate = Math.min(100, Math.max(0, Number(taxRate) || 0));
    const taxAmount = Number(((subtotal * safeTaxRate) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount).toFixed(2));

    const prefix = type === 'Quotation' ? 'QT' : 'INV';
    const year = new Date().getFullYear();
    const count = await Invoice.countDocuments();
    const invoiceNumber = `${prefix}-${year}-${String(count + 1).padStart(4, '0')}`;

    const invoice = await Invoice.create({
      invoiceNumber,
      type,
      client: clientId,
      deal: dealId || null,
      items: normalizedItems,
      subtotal,
      taxRate: safeTaxRate,
      taxAmount,
      totalAmount,
      dueDate: dueDate ? new Date(dueDate) : null,
      notes: notes || '',
      createdBy: req.user._id,
    });

    await recordAudit({
      actor: req.user._id,
      action: 'INVOICE_CREATE',
      entityType: 'Invoice',
      entityId: invoice._id,
      description: `Created ${invoiceNumber} for ₹${totalAmount}`,
      ipAddress: req.ip,
    });

    const populated = await Invoice.findById(invoice._id).populate('client', 'name companyName phone email');
    res.status(201).json({ invoice: populated });
  } catch (err) {
    next(err);
  }
}

export async function updateInvoiceStatus(req, res, next) {
  try {
    const { status, paidAmount } = req.body;
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ message: 'Invoice not found' });

    if (paidAmount !== undefined) {
      invoice.paidAmount = Math.min(invoice.totalAmount, Math.max(0, Number(paidAmount) || 0));
    }
    if (status) invoice.status = status;
    await invoice.save();

    res.json({ invoice });
  } catch (err) {
    next(err);
  }
}

export async function listAllPayments(req, res, next) {
  try {
    const payments = await Payment.find()
      .populate('lead', 'name phone')
      .populate('deal', 'packageName dealAmount')
      .populate('recordedBy', 'name')
      .sort({ paidAt: -1 })
      .limit(100);
    res.json({ payments });
  } catch (err) {
    next(err);
  }
}


export async function getOwnerLedger(req, res, next) {
  try {
    const [deals, projects, paymentsAgg, expensesAgg, recentPayments] = await Promise.all([
      Deal.find()
        .populate('lead', 'name phone city')
        .populate('client', 'name phone city')
        .populate('executive', 'name')
        .sort({ closedAt: -1 }),
      import('../models/Project.js').then(({ default: Project }) =>
        Project.find().populate('client', 'name phone companyName').sort({ createdAt: -1 })
      ),
      Payment.aggregate([{ $group: { _id: null, total: { $sum: '$amount' } } }]),
      Expense.aggregate([{ $group: { _id: null, total: { $sum: '$amount' } } }]),
      Payment.find()
        .populate('lead', 'name phone')
        .populate('client', 'name phone')
        .populate('deal', 'packageName')
        .sort({ paidAt: -1 })
        .limit(20),
    ]);

    const projectByDealId = new Map();
    const standaloneProjects = [];
    for (const p of projects) {
      if (p.deal) projectByDealId.set(String(p.deal), p);
      else standaloneProjects.push(p);
    }

    const rows = [];

    for (const d of deals) {
      const linkedProj = projectByDealId.get(String(d._id));
      rows.push({
        id: String(d._id),
        kind: 'deal',
        dealId: String(d._id),
        projectId: linkedProj ? String(linkedProj._id) : null,
        title: linkedProj?.name || d.packageName,
        packageName: d.packageName,
        clientName: d.client?.name || d.lead?.name || linkedProj?.client?.name || '—',
        clientPhone: d.client?.phone || d.lead?.phone || linkedProj?.client?.phone || '',
        executiveName: d.executive?.name || '—',
        totalValue: d.dealAmount,
        earnedAmount: d.advancePayment,
        remainingAmount: d.remainingPayment,
        paymentStatus: d.paymentStatus,
        deliveryStatus: linkedProj?.deliveryStatus || 'Delivered',
        date: d.closedAt,
      });
    }

    for (const p of standaloneProjects) {
      const totalVal = p.projectValue || 0;
      const earned =
        p.paidAmount > 0
          ? Math.min(totalVal, p.paidAmount)
          : p.paymentStatus === 'Paid'
          ? totalVal
          : 0;
      const computedPayStatus =
        earned >= totalVal && totalVal > 0 ? 'Paid' : earned > 0 ? 'Partial' : p.paymentStatus || 'Pending';
      rows.push({
        id: String(p._id),
        kind: 'project',
        dealId: null,
        projectId: String(p._id),
        title: p.name,
        packageName: 'Custom Project',
        clientName: p.client?.name || 'Internal',
        clientPhone: p.client?.phone || '',
        executiveName: '—',
        totalValue: totalVal,
        earnedAmount: earned,
        remainingAmount: Math.max(0, totalVal - earned),
        paymentStatus: computedPayStatus,
        deliveryStatus: p.deliveryStatus,
        date: p.createdAt,
      });
    }

    const totalProjectValue = rows.reduce((s, r) => s + r.totalValue, 0);
    const totalEarned = rows.reduce((s, r) => s + r.earnedAmount, 0);
    const totalRemaining = rows.reduce((s, r) => s + r.remainingAmount, 0);
    const totalExpenses = expensesAgg[0]?.total || 0;
    const netProfit = totalEarned - totalExpenses;

    res.json({
      summary: {
        totalProjectValue,
        totalEarned,
        totalRemaining,
        totalExpenses,
        netProfit,
        projectsCount: rows.length,
      },
      rows,
      recentPayments,
    });
  } catch (err) {
    next(err);
  }
}

export async function createOwnerLedgerEntry(req, res, next) {
  try {
    const {
      projectName,
      clientName,
      clientPhone,
      totalValue,
      paidAmount = 0,
      paymentMethod = 'UPI',
      referenceId = '',
      deliveryStatus = 'In Progress',
      notes = '',
    } = req.body;

    const [{ default: Client }, { default: Project }, { normalizePhone }] =
      await Promise.all([
        import('../models/Client.js'),
        import('../models/Project.js'),
        import('../utils/phone.js'),
      ]);

    const norm = normalizePhone(clientPhone);
    if (!norm) {
      return res.status(400).json({ message: 'Valid client phone number is required' });
    }

    let client = await Client.findOne({ normalizedPhone: norm });
    const totalNum = Math.max(0, Number(totalValue) || 0);
    const paidNum = Math.min(totalNum, Math.max(0, Number(paidAmount) || 0));

    if (!client) {
      client = await Client.create({
        name: clientName,
        phone: clientPhone,
        normalizedPhone: norm,
        accountManager: req.user._id,
        totalBilled: totalNum,
        totalPaid: paidNum,
      });
    } else {
      client.totalBilled += totalNum;
      client.totalPaid += paidNum;
      await client.save();
    }

    const deal = await Deal.create({
      lead: null,
      client: client._id,
      executive: req.user._id,
      packageName: projectName,
      dealAmount: totalNum,
      advancePayment: paidNum,
      commissionRate: 0,
      notes,
    });

    if (paidNum > 0) {
      await Payment.create({
        deal: deal._id,
        lead: null,
        client: client._id,
        amount: paidNum,
        method: paymentMethod,
        referenceId,
        recordedBy: req.user._id,
      });
    }

    const project = await Project.create({
      name: projectName,
      client: client._id,
      deal: deal._id,
      projectValue: totalNum,
      paymentStatus: deal.paymentStatus,
      deliveryStatus,
      createdBy: req.user._id,
    });

    await recordAudit({
      actor: req.user._id,
      action: 'OWNER_LEDGER_ENTRY',
      entityType: 'Deal',
      entityId: deal._id,
      description: `Added project "${projectName}" (₹${totalNum}, paid ₹${paidNum})`,
      ipAddress: req.ip,
    });

    res.status(201).json({ deal, project, client });
  } catch (err) {
    next(err);
  }
}


export async function updateOwnerLedgerEntry(req, res, next) {
  try {
    const { dealId, projectId, title, totalValue, earnedAmount, deliveryStatus } = req.body;
    const { default: Project } = await import('../models/Project.js');

    const totalNum = totalValue !== undefined ? Math.max(0, Number(totalValue) || 0) : undefined;
    const earnedNum = earnedAmount !== undefined ? Math.max(0, Number(earnedAmount) || 0) : undefined;

    if (dealId) {
      const deal = await Deal.findById(dealId);
      if (!deal) return res.status(404).json({ message: 'Deal not found' });

      if (title !== undefined) deal.packageName = title;
      if (totalNum !== undefined) deal.dealAmount = totalNum;
      if (earnedNum !== undefined) deal.advancePayment = Math.min(deal.dealAmount, earnedNum);
      await deal.save();

      if (projectId) {
        const proj = await Project.findById(projectId);
        if (proj) {
          if (title !== undefined) proj.name = title;
          if (totalNum !== undefined) proj.projectValue = totalNum;
          if (earnedNum !== undefined) proj.paidAmount = Math.min(proj.projectValue, earnedNum);
          proj.paymentStatus = deal.paymentStatus;
          if (deliveryStatus !== undefined) proj.deliveryStatus = deliveryStatus;
          await proj.save();
        }
      }
    } else if (projectId) {
      const proj = await Project.findById(projectId);
      if (!proj) return res.status(404).json({ message: 'Project not found' });

      if (title !== undefined) proj.name = title;
      if (totalNum !== undefined) proj.projectValue = totalNum;
      if (earnedNum !== undefined) {
        proj.paidAmount = Math.min(proj.projectValue, earnedNum);
        proj.paymentStatus =
          proj.paidAmount >= proj.projectValue && proj.projectValue > 0
            ? 'Paid'
            : proj.paidAmount > 0
            ? 'Partial'
            : 'Pending';
      }
      if (deliveryStatus !== undefined) proj.deliveryStatus = deliveryStatus;
      await proj.save();
    } else {
      return res.status(400).json({ message: 'dealId or projectId is required' });
    }

    await recordAudit({
      actor: req.user._id,
      action: 'OWNER_LEDGER_UPDATE',
      entityType: 'Finance',
      entityId: dealId || projectId,
      description: `Updated ledger entry "${title || ''}"`,
      ipAddress: req.ip,
    });

    res.json({ message: 'Ledger entry updated' });
  } catch (err) {
    next(err);
  }
}


export async function getMonthlySheet(req, res, next) {
  try {
    const { start, end, label } = getMonthRange(req.query.month);
    const [{ default: MonthlySheet }, { default: PayrollRecord }] = await Promise.all([
      import('../models/MonthlySheet.js'),
      import('../models/PayrollRecord.js'),
    ]);

    const [sheet, history, payAgg, payrollAgg, adsExpAgg] = await Promise.all([
      MonthlySheet.findOne({ month: label }),
      MonthlySheet.find().sort({ month: -1 }).limit(24),
      Payment.aggregate([
        { $match: { paidAt: { $gte: start, $lte: end } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      PayrollRecord.aggregate([
        { $match: { month: label } },
        {
          $group: {
            _id: null,
            salaries: { $sum: '$baseSalary' },
            incentives: { $sum: '$incentives' },
          },
        },
      ]),
      Expense.aggregate([
        { $match: { date: { $gte: start, $lte: end }, category: 'Meta Ads' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);

    res.json({
      month: label,
      sheet: sheet || {
        month: label,
        revenue: 0,
        adsExpense: 0,
        internSalaries: 0,
        incentives: 0,
        softwareHosting: 0,
        operational: 0,
        otherItems: [],
        totalExpenses: 0,
        netProfit: 0,
        profitMarginPct: 0,
        notes: '',
      },
      crmSuggestions: {
        revenue: payAgg[0]?.total || 0,
        internSalaries: payrollAgg[0]?.salaries || 0,
        incentives: payrollAgg[0]?.incentives || 0,
        adsExpense: adsExpAgg[0]?.total || 0,
      },
      history,
    });
  } catch (err) {
    next(err);
  }
}

export async function upsertMonthlySheet(req, res, next) {
  try {
    const { default: MonthlySheet } = await import('../models/MonthlySheet.js');
    const {
      month,
      revenue = 0,
      adsExpense = 0,
      internSalaries = 0,
      incentives = 0,
      softwareHosting = 0,
      operational = 0,
      otherItems = [],
      notes = '',
    } = req.body;

    if (!month) return res.status(400).json({ message: 'Month is required' });

    const cleanOther = Array.isArray(otherItems)
      ? otherItems
          .filter((i) => i && String(i.title || '').trim())
          .map((i) => ({
            title: String(i.title).trim(),
            amount: Math.max(0, Number(i.amount) || 0),
          }))
      : [];

    let sheet = await MonthlySheet.findOne({ month });
    if (!sheet) {
      sheet = new MonthlySheet({ month });
    }

    sheet.revenue = Math.max(0, Number(revenue) || 0);
    sheet.adsExpense = Math.max(0, Number(adsExpense) || 0);
    sheet.internSalaries = Math.max(0, Number(internSalaries) || 0);
    sheet.incentives = Math.max(0, Number(incentives) || 0);
    sheet.softwareHosting = Math.max(0, Number(softwareHosting) || 0);
    sheet.operational = Math.max(0, Number(operational) || 0);
    sheet.otherItems = cleanOther;
    sheet.notes = notes;
    sheet.updatedBy = req.user._id;

    await sheet.save();

    await recordAudit({
      actor: req.user._id,
      action: 'MONTHLY_SHEET_SAVE',
      entityType: 'MonthlySheet',
      entityId: sheet._id,
      description: `Saved monthly profit sheet for ${month} (Net: ₹${sheet.netProfit})`,
      ipAddress: req.ip,
    });

    res.json({ sheet });
  } catch (err) {
    next(err);
  }
}
