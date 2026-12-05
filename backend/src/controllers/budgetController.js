import Budget, { BUDGET_CATEGORIES } from '../models/Budget.js';
import Expense from '../models/Expense.js';
import { recordAudit } from '../services/auditService.js';

export async function listBudgets(req, res, next) {
  try {
    const now = new Date();
    const month = req.query.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [y, m] = month.split('-').map(Number);
    const start = new Date(y, m - 1, 1, 0, 0, 0, 0);
    const end = new Date(y, m, 0, 23, 59, 59, 999);

    const [budgets, expenseAgg] = await Promise.all([
      Budget.find({ month }).sort({ category: 1 }),
      Expense.aggregate([
        { $match: { date: { $gte: start, $lte: end } } },
        { $group: { _id: '$category', total: { $sum: '$amount' } } },
      ]),
    ]);

    const expMap = new Map(expenseAgg.map((e) => [e._id, e.total]));
    const totalActualExpenses = expenseAgg.reduce((s, e) => s + e.total, 0);

    const rows = budgets.map((b) => {
      const actualAmount = b.category === 'Total Business' ? totalActualExpenses : expMap.get(b.category) || 0;
      const remainingAmount = b.plannedAmount - actualAmount;
      const utilizationPct = b.plannedAmount > 0 ? Number(((actualAmount / b.plannedAmount) * 100).toFixed(1)) : 0;

      let alertStatus = 'OK';
      if (utilizationPct >= 100) alertStatus = 'EXCEEDED';
      else if (utilizationPct >= b.alertThresholdPct) alertStatus = 'WARNING';

      return {
        _id: b._id,
        month: b.month,
        category: b.category,
        plannedAmount: b.plannedAmount,
        actualAmount,
        remainingAmount,
        utilizationPct,
        alertThresholdPct: b.alertThresholdPct,
        alertStatus,
        notes: b.notes,
      };
    });

    res.json({
      month,
      categories: BUDGET_CATEGORIES,
      budgets: rows,
      totalActualExpenses,
    });
  } catch (err) {
    next(err);
  }
}

export async function upsertBudget(req, res, next) {
  try {
    const { month, category, plannedAmount, alertThresholdPct = 80, notes = '' } = req.body;
    const budget = await Budget.findOneAndUpdate(
      { month, category },
      {
        month,
        category,
        plannedAmount: Math.max(0, Number(plannedAmount) || 0),
        alertThresholdPct: Math.min(100, Math.max(1, Number(alertThresholdPct) || 80)),
        notes,
        createdBy: req.user._id,
      },
      { upsert: true, new: true }
    );

    await recordAudit({
      actor: req.user._id,
      action: 'BUDGET_UPSERT',
      entityType: 'Budget',
      entityId: budget._id,
      description: `Set ${category} budget for ${month} to ₹${budget.plannedAmount}`,
      ipAddress: req.ip,
    });

    res.json({ budget });
  } catch (err) {
    next(err);
  }
}

export async function deleteBudget(req, res, next) {
  try {
    await Budget.findByIdAndDelete(req.params.id);
    res.json({ message: 'Budget removed' });
  } catch (err) {
    next(err);
  }
}
