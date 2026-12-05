import Deal from '../models/Deal.js';
import Lead from '../models/Lead.js';
import Payment from '../models/Payment.js';
import Client from '../models/Client.js';
import User from '../models/User.js';
import { recordAudit } from '../services/auditService.js';
import { sendConversionEvent } from '../services/capiService.js';
import { isSuperAdmin } from '../middleware/auth.js';

async function syncClientFromDeal({ lead, dealAmount, advancePayment, executiveId }) {
  let client = await Client.findOne({
    $or: [{ lead: lead._id }, ...(lead.normalizedPhone ? [{ normalizedPhone: lead.normalizedPhone }] : [])],
  });
  if (!client) {
    client = new Client({
      lead: lead._id,
      name: lead.name,
      companyName: lead.businessType || '',
      phone: lead.phone,
      normalizedPhone: lead.normalizedPhone,
      email: lead.email || '',
      city: lead.city || '',
      accountManager: executiveId,
      totalBilled: dealAmount,
      totalPaid: advancePayment,
    });
  } else {
    client.totalBilled += dealAmount;
    client.totalPaid += advancePayment;
  }
  await client.save();
  return client;
}

export async function listDeals(req, res, next) {
  try {
    const canViewAll = isSuperAdmin(req.user) || req.user.role === 'finance_manager';
    const scope = canViewAll ? {} : { executive: req.user._id };
    const { paymentStatus } = req.query;
    if (paymentStatus && paymentStatus !== 'all') {
      scope.paymentStatus = paymentStatus;
    }

    const deals = await Deal.find(scope)
      .populate('lead', 'name phone email city')
      .populate('executive', 'name email commissionRate')
      .sort({ closedAt: -1 });

    const summary = deals.reduce(
      (acc, d) => {
        acc.totalRevenue += d.dealAmount;
        acc.totalCollected += d.advancePayment;
        acc.totalRemaining += d.remainingPayment;
        acc.totalCommission += d.commissionAmount;
        return acc;
      },
      { totalRevenue: 0, totalCollected: 0, totalRemaining: 0, totalCommission: 0 }
    );

    res.json({ deals, summary });
  } catch (err) {
    next(err);
  }
}

export async function createDeal(req, res, next) {
  try {
    const { leadId, packageName, dealAmount, advancePayment, paymentMethod, referenceId, notes, executiveId } =
      req.body;

    const lead = await Lead.findById(leadId);
    if (!lead) return res.status(404).json({ message: 'Lead not found' });

    const execId = isSuperAdmin(req.user) ? executiveId || lead.assignedTo || req.user._id : req.user._id;
    const execUser = await User.findById(execId);

    const deal = await Deal.create({
      lead: lead._id,
      executive: execId,
      packageName,
      dealAmount: Number(dealAmount),
      advancePayment: Number(advancePayment) || 0,
      commissionRate: execUser?.commissionRate ?? 5,
      notes: notes || '',
    });

    if (deal.advancePayment > 0) {
      await Payment.create({
        deal: deal._id,
        lead: lead._id,
        amount: deal.advancePayment,
        method: paymentMethod || 'UPI',
        referenceId: referenceId || '',
        recordedBy: req.user._id,
      });
    }

    lead.status = 'Won';
    lead.dealValue = deal.dealAmount;
    if (!lead.assignedTo) lead.assignedTo = execId;
    lead.history.push({
      action: 'Deal Closed (Won)',
      details: `${packageName} — ₹${deal.dealAmount}`,
      actor: req.user._id,
    });
    await lead.save();

    await syncClientFromDeal({
      lead,
      dealAmount: deal.dealAmount,
      advancePayment: deal.advancePayment,
      executiveId: execId,
    });

    if (deal.dealAmount > 0) {
      sendConversionEvent({ lead, eventName: 'Purchase', value: deal.dealAmount });
    }

    await recordAudit({
      actor: req.user._id,
      action: 'DEAL_CREATE',
      entityType: 'Deal',
      entityId: deal._id,
      description: `Closed deal ${packageName} for ₹${deal.dealAmount}`,
      ipAddress: req.ip,
    });

    const populated = await Deal.findById(deal._id)
      .populate('lead', 'name phone email city')
      .populate('executive', 'name email commissionRate');

    res.status(201).json({ deal: populated });
  } catch (err) {
    next(err);
  }
}

export async function addDealPayment(req, res, next) {
  try {
    const { amount, method, referenceId } = req.body;
    const deal = await Deal.findById(req.params.id);
    if (!deal) return res.status(404).json({ message: 'Deal not found' });

    const payAmount = Number(amount);
    if (!payAmount || payAmount <= 0) {
      return res.status(400).json({ message: 'Valid payment amount is required' });
    }

    await Payment.create({
      deal: deal._id,
      lead: deal.lead,
      amount: payAmount,
      method: method || 'UPI',
      referenceId: referenceId || '',
      recordedBy: req.user._id,
    });

    deal.advancePayment += payAmount;
    await deal.save();

    const client = await Client.findOne({ lead: deal.lead });
    if (client) {
      client.totalPaid += payAmount;
      await client.save();
    }

    await recordAudit({
      actor: req.user._id,
      action: 'PAYMENT_RECORD',
      entityType: 'Deal',
      entityId: deal._id,
      description: `Recorded payment of ₹${payAmount}`,
      ipAddress: req.ip,
    });

    const populated = await Deal.findById(deal._id)
      .populate('lead', 'name phone email city')
      .populate('executive', 'name email commissionRate');

    res.json({ deal: populated });
  } catch (err) {
    next(err);
  }
}
