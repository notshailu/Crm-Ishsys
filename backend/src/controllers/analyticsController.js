import Campaign from '../models/Campaign.js';
import Lead from '../models/Lead.js';
import Payment from '../models/Payment.js';
import Expense from '../models/Expense.js';
import Deal from '../models/Deal.js';
import User from '../models/User.js';
import { isSuperAdmin } from '../middleware/auth.js';

export async function getCampaignAnalytics(req, res, next) {
  try {
    const { campaignName, dateFrom, dateTo } = req.query;

    const leadFilter = {};
    if (!isSuperAdmin(req.user)) {
      leadFilter.assignedTo = req.user._id;
    }
    if (campaignName) {
      leadFilter.campaignName = new RegExp(campaignName, 'i');
    }
    if (dateFrom || dateTo) {
      leadFilter.createdAt = {};
      if (dateFrom) leadFilter.createdAt.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        leadFilter.createdAt.$lte = end;
      }
    }

    const [campaigns, crmAgg] = await Promise.all([
      Campaign.find(campaignName ? { name: new RegExp(campaignName, 'i') } : {}).lean(),
      Lead.aggregate([
        { $match: { ...leadFilter, campaignName: { $ne: '' } } },
        {
          $group: {
            _id: '$campaignName',
            crmLeads: { $sum: 1 },
            qualifiedLeads: {
              $sum: {
                $cond: [
                  {
                    $in: [
                      '$status',
                      [
                        'Interested',
                        'Demo Scheduled',
                        'Demo Completed',
                        'Negotiation',
                        'Payment Pending',
                        'Won',
                      ],
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            demos: {
              $sum: {
                $cond: [
                  { $in: ['$status', ['Demo Scheduled', 'Demo Completed', 'Won']] },
                  1,
                  0,
                ],
              },
            },
            sales: { $sum: { $cond: [{ $eq: ['$status', 'Won'] }, 1, 0] } },
            revenue: {
              $sum: { $cond: [{ $eq: ['$status', 'Won'] }, '$dealValue', 0] },
            },
          },
        },
      ]),
    ]);

    const crmMap = new Map(crmAgg.map((r) => [r._id.toLowerCase(), r]));
    const rows = [];
    const seen = new Set();

    for (const c of campaigns) {
      const key = c.name.toLowerCase();
      seen.add(key);
      const crm = crmMap.get(key) || {};
      const spend = c.insights?.spend || 0;
      const sales = crm.sales || 0;
      const revenue = crm.revenue || 0;

      rows.push({
        campaignName: c.name,
        meta: {
          spend,
          impressions: c.insights?.impressions || 0,
          reach: c.insights?.reach || 0,
          clicks: c.insights?.clicks || 0,
          leads: c.insights?.leads || 0,
          cpl: c.insights?.cpl || 0,
        },
        crm: {
          leads: crm.crmLeads || 0,
          qualifiedLeads: crm.qualifiedLeads || 0,
          demos: crm.demos || 0,
          sales,
          revenue,
          cpa: sales > 0 ? Number((spend / sales).toFixed(2)) : 0,
          roas: spend > 0 ? Number((revenue / spend).toFixed(2)) : 0,
        },
      });
    }

    // Include CRM campaigns that haven't been synced from Meta yet
    for (const crm of crmAgg) {
      const key = crm._id.toLowerCase();
      if (seen.has(key)) continue;
      rows.push({
        campaignName: crm._id,
        meta: { spend: 0, impressions: 0, reach: 0, clicks: 0, leads: 0, cpl: 0 },
        crm: {
          leads: crm.crmLeads || 0,
          qualifiedLeads: crm.qualifiedLeads || 0,
          demos: crm.demos || 0,
          sales: crm.sales || 0,
          revenue: crm.revenue || 0,
          cpa: 0,
          roas: 0,
        },
      });
    }

    const totals = rows.reduce(
      (acc, r) => {
        acc.spend += r.meta.spend;
        acc.metaLeads += r.meta.leads;
        acc.crmLeads += r.crm.leads;
        acc.sales += r.crm.sales;
        acc.revenue += r.crm.revenue;
        return acc;
      },
      { spend: 0, metaLeads: 0, crmLeads: 0, sales: 0, revenue: 0 }
    );

    res.json({
      rows,
      totals: {
        ...totals,
        cpa: totals.sales > 0 ? Number((totals.spend / totals.sales).toFixed(2)) : 0,
        roas: totals.spend > 0 ? Number((totals.revenue / totals.spend).toFixed(2)) : 0,
      },
    });
  } catch (err) {
    next(err);
  }
}


export async function getBusinessAnalytics(req, res, next) {
  try {
    const now = new Date();
    const month = req.query.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [y, m] = month.split('-').map(Number);
    const start = new Date(y, m - 1, 1, 0, 0, 0, 0);
    const end = new Date(y, m, 0, 23, 59, 59, 999);

    const sixMonthsAgo = new Date(start);
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);

    const [
      monthlyRevAgg,
      monthlyExpAgg,
      totalLeads,
      qualifiedLeads,
      dealsWon,
      metaSpendAgg,
      marketingExpAgg,
      productRevAgg,
      empPerfAgg,
      revHistoryAgg,
      expHistoryAgg,
    ] = await Promise.all([
      Payment.aggregate([
        { $match: { paidAt: { $gte: start, $lte: end } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Expense.aggregate([
        { $match: { date: { $gte: start, $lte: end } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Lead.countDocuments(),
      Lead.countDocuments({
        status: { $in: ['Interested', 'Demo Scheduled', 'Demo Completed', 'Negotiation', 'Payment Pending', 'Won'] },
      }),
      Lead.countDocuments({ status: 'Won' }),
      Campaign.aggregate([{ $group: { _id: null, spend: { $sum: '$insights.spend' } } }]),
      Expense.aggregate([
        { $match: { category: { $in: ['Meta Ads', 'Marketing'] } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Deal.aggregate([
        {
          $group: {
            _id: '$packageName',
            deals: { $sum: 1 },
            revenue: { $sum: '$dealAmount' },
          },
        },
        { $sort: { revenue: -1 } },
      ]),
      Deal.aggregate([
        {
          $group: {
            _id: '$executive',
            deals: { $sum: 1 },
            revenue: { $sum: '$dealAmount' },
          },
        },
        { $sort: { revenue: -1 } },
      ]),
      Payment.aggregate([
        { $match: { paidAt: { $gte: sixMonthsAgo } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$paidAt' } }, revenue: { $sum: '$amount' } } },
      ]),
      Expense.aggregate([
        { $match: { date: { $gte: sixMonthsAgo } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, expenses: { $sum: '$amount' } } },
      ]),
    ]);

    const monthlyRevenue = monthlyRevAgg[0]?.total || 0;
    const monthlyExpenses = monthlyExpAgg[0]?.total || 0;
    const operatingProfit = monthlyRevenue - monthlyExpenses;
    const leadConversionRate = totalLeads > 0 ? Number(((dealsWon / totalLeads) * 100).toFixed(1)) : 0;

    const metaSpend = metaSpendAgg[0]?.spend || 0;
    const totalMarketingSpend = metaSpend + (marketingExpAgg[0]?.total || 0);
    const totalCrmDealRevenue = productRevAgg.reduce((s, p) => s + p.revenue, 0);

    const campaignROI = metaSpend > 0 ? Number((((totalCrmDealRevenue - metaSpend) / metaSpend) * 100).toFixed(1)) : 0;
    const costPerQualifiedLead = qualifiedLeads > 0 ? Number((metaSpend / qualifiedLeads).toFixed(2)) : 0;
    const customerAcquisitionCost = dealsWon > 0 ? Number((totalMarketingSpend / dealsWon).toFixed(2)) : 0;

    const users = await User.find({ _id: { $in: empPerfAgg.map((e) => e._id) } }).select('name role');
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    const compMap = new Map();
    for (const r of revHistoryAgg) compMap.set(r._id, { month: r._id, revenue: r.revenue, expenses: 0 });
    for (const e of expHistoryAgg) {
      const curr = compMap.get(e._id) || { month: e._id, revenue: 0, expenses: 0 };
      curr.expenses = e.expenses;
      compMap.set(e._id, curr);
    }
    const monthlyComparison = Array.from(compMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((mRow) => ({ ...mRow, profit: mRow.revenue - mRow.expenses }));

    res.json({
      month,
      kpis: {
        monthlyRevenue,
        monthlyExpenses,
        operatingProfit,
        leadConversionRate,
        campaignROI,
        costPerQualifiedLead,
        customerAcquisitionCost,
      },
      productRevenue: productRevAgg.map((p) => ({
        packageName: p._id,
        deals: p.deals,
        revenue: p.revenue,
      })),
      employeePerformance: empPerfAgg.map((e) => ({
        name: userMap.get(String(e._id))?.name || 'Unknown',
        role: userMap.get(String(e._id))?.role || '',
        deals: e.deals,
        revenue: e.revenue,
      })),
      monthlyComparison,
    });
  } catch (err) {
    next(err);
  }
}
