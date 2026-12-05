import Lead, { LEAD_STATUSES } from '../models/Lead.js';
import User from '../models/User.js';
import Campaign from '../models/Campaign.js';
import FollowUp from '../models/FollowUp.js';
import Conversation from '../models/Conversation.js';
import { isSuperAdmin } from '../middleware/auth.js';

export async function getDashboardStats(req, res, next) {
  try {
    const scope = isSuperAdmin(req.user) ? {} : { assignedTo: req.user._id };
    const execScope = isSuperAdmin(req.user) ? {} : { executive: req.user._id };

    const range = req.query.range || '30d';
    const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
    const rangeStart = new Date();
    rangeStart.setDate(rangeStart.getDate() - days);
    rangeStart.setHours(0, 0, 0, 0);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
    fourteenDaysAgo.setHours(0, 0, 0, 0);

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const [
      totalLeads,
      newLeadsToday,
      statusCounts,
      statusValueAgg,
      revenueAgg,
      dailyAgg,
      monthlySalesAgg,
      campaignAgg,
      executiveAgg,
      metaCampaigns,
      todaysFollowUps,
      dueFollowUpsCount,
      whatsappQueue,
      whatsappWaitingCount,
    ] = await Promise.all([
      Lead.countDocuments(scope),
      Lead.countDocuments({ ...scope, createdAt: { $gte: startOfToday } }),
      Lead.aggregate([
        { $match: scope },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Lead.aggregate([
        { $match: scope },
        { $group: { _id: '$status', count: { $sum: 1 }, value: { $sum: '$dealValue' } } },
      ]),
      Lead.aggregate([
        { $match: { ...scope, status: 'Won' } },
        { $group: { _id: null, totalRevenue: { $sum: '$dealValue' } } },
      ]),
      Lead.aggregate([
        { $match: { ...scope, createdAt: { $gte: fourteenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            leads: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Lead.aggregate([
        { $match: { ...scope, status: 'Won', updatedAt: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$updatedAt' } },
            revenue: { $sum: '$dealValue' },
            deals: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Lead.aggregate([
        { $match: { ...scope, campaignName: { $ne: '' } } },
        {
          $group: {
            _id: '$campaignName',
            leads: { $sum: 1 },
            won: { $sum: { $cond: [{ $eq: ['$status', 'Won'] }, 1, 0] } },
            revenue: {
              $sum: { $cond: [{ $eq: ['$status', 'Won'] }, '$dealValue', 0] },
            },
          },
        },
        { $sort: { leads: -1 } },
        { $limit: 8 },
      ]),
      Lead.aggregate([
        { $match: { ...scope, assignedTo: { $ne: null } } },
        {
          $group: {
            _id: '$assignedTo',
            totalLeads: { $sum: 1 },
            won: { $sum: { $cond: [{ $eq: ['$status', 'Won'] }, 1, 0] } },
            revenue: {
              $sum: { $cond: [{ $eq: ['$status', 'Won'] }, '$dealValue', 0] },
            },
          },
        },
      ]),
      Campaign.find().sort({ 'insights.spend': -1 }).limit(5).lean(),
      FollowUp.find({ ...execScope, status: 'Pending', dueAt: { $lte: endOfToday } })
        .populate('lead', 'name dealValue status')
        .sort({ dueAt: 1 })
        .limit(4)
        .lean(),
      FollowUp.countDocuments({ ...execScope, status: 'Pending', dueAt: { $lte: endOfToday } }),
      Conversation.find(scope).sort({ lastMessageAt: -1 }).limit(4).lean(),
      Conversation.countDocuments({ ...scope, unreadCount: { $gt: 0 } }),
    ]);

    const statusMap = Object.fromEntries(statusCounts.map((s) => [s._id, s.count]));
    const valMap = Object.fromEntries(statusValueAgg.map((s) => [s._id, s]));

    const dealsWon = statusMap['Won'] || 0;
    const dealsLost = statusMap['Lost'] || 0;
    const totalRevenue = revenueAgg[0]?.totalRevenue || 0;
    const conversionRate = totalLeads > 0 ? Number(((dealsWon / totalLeads) * 100).toFixed(1)) : 0;

    const activePipelineStatuses = [
      'Interested',
      'Demo Scheduled',
      'Demo Completed',
      'Negotiation',
      'Payment Pending',
    ];
    const activePipelineValue = activePipelineStatuses.reduce(
      (sum, st) => sum + (valMap[st]?.value || 0),
      0
    );
    const qualifiedCount = activePipelineStatuses.reduce(
      (sum, st) => sum + (valMap[st]?.count || 0),
      0
    );

    const metaTotals = metaCampaigns.reduce(
      (acc, c) => {
        acc.spend += c.insights?.spend || 0;
        acc.leads += c.insights?.leads || 0;
        return acc;
      },
      { spend: 0, leads: 0 }
    );
    const metaCpl = metaTotals.leads > 0 ? Math.round(metaTotals.spend / metaTotals.leads) : 0;

    const superAdmin = isSuperAdmin(req.user);

    const execIds = executiveAgg.map((e) => e._id);
    const execUsers = await User.find({ _id: { $in: execIds } }).select('name');
    const execNameMap = Object.fromEntries(execUsers.map((u) => [String(u._id), u.name]));

    res.json({
      range,
      kpis: {
        totalLeads,
        newLeadsToday,
        freshCount: statusMap['New Lead'] || 0,
        connectedCount: statusMap['Connected'] || 0,
        notConnectedCount: statusMap['Contacted'] || 0,
        contactedLeads: statusMap['Contacted'] || 0,
        interestedLeads: statusMap['Interested'] || 0,
        meetingsScheduled: statusMap['Demo Scheduled'] || 0,
        meetingsCompleted: statusMap['Demo Completed'] || 0,
        dealsWon,
        dealsLost,
        paymentCount: (statusMap['Payment Pending'] || 0) + dealsWon,
        totalRevenue: superAdmin || req.user.role === 'executive' ? totalRevenue : 0,
        conversionRate,
        activePipelineValue: superAdmin || req.user.role === 'executive' ? activePipelineValue : 0,
        qualifiedCount,
        metaLeads: superAdmin ? metaTotals.leads : 0,
        metaSpend: superAdmin ? Math.round(metaTotals.spend) : 0,
        metaCpl: superAdmin ? metaCpl : 0,
        whatsappWaitingCount,
        dueFollowUpsCount,
      },
      pipelineSummary: [
        {
          label: 'NEW LEADS',
          count: totalLeads,
          sub: `${conversionRate}% conv.`,
        },
        {
          label: 'QUALIFIED',
          count: (statusMap['Interested'] || 0) + (statusMap['Connected'] || 0),
          sub: `₹${Math.round((valMap['Interested']?.value || 0) / 1000)}k`,
        },
        {
          label: 'DEMO / PROPOSAL',
          count: (statusMap['Demo Scheduled'] || 0) + (statusMap['Demo Completed'] || 0),
          sub: `₹${Math.round(((valMap['Demo Scheduled']?.value || 0) + (valMap['Demo Completed']?.value || 0)) / 1000)}k`,
        },
        {
          label: 'NEGOTIATION',
          count: (statusMap['Negotiation'] || 0) + (statusMap['Payment Pending'] || 0),
          sub: `₹${Math.round(((valMap['Negotiation']?.value || 0) + (valMap['Payment Pending']?.value || 0)) / 1000)}k`,
        },
        {
          label: 'WON',
          count: dealsWon,
          sub: `₹${Math.round(totalRevenue / 1000)}k`,
          highlight: true,
        },
      ],
      metaCampaigns: superAdmin
        ? metaCampaigns.map((c) => ({
            _id: c._id,
            name: c.name,
            objective: c.objective || 'OUTCOME_LEADS',
            adsCount: c.ads?.length || 0,
            status: c.status,
            spend: Math.round(c.insights?.spend || 0),
            clicks: c.insights?.clicks || 0,
            leads: c.insights?.leads || 0,
            cpl: Math.round(c.insights?.cpl || 0),
          }))
        : [],
      todaysFollowUps: todaysFollowUps.map((f) => ({
        _id: f._id,
        leadName: f.lead?.name || 'Lead',
        note: f.note,
        dueAt: f.dueAt,
      })),
      whatsappQueue: whatsappQueue.map((c) => ({
        _id: c._id,
        customerName: c.customerName || c.phone,
        lastMessagePreview: c.lastMessagePreview || 'No messages',
        lastMessageAt: c.lastMessageAt,
      })),
      charts: {
        dailyLeadGeneration: dailyAgg.map((d) => ({ date: d._id, leads: d.leads })),
        monthlySales: monthlySalesAgg.map((m) => ({
          month: m._id,
          revenue: m.revenue,
          deals: m.deals,
        })),
        conversionFunnel: LEAD_STATUSES.map((stage) => ({
          stage,
          count: statusMap[stage] || 0,
        })),
        executivePerformance: executiveAgg.map((e) => ({
          name: execNameMap[String(e._id)] || 'Unknown',
          leads: e.totalLeads,
          won: e.won,
          revenue: e.revenue,
        })),
        campaignPerformance: campaignAgg.map((c) => ({
          campaign: c._id,
          leads: c.leads,
          won: c.won,
          revenue: c.revenue,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}
