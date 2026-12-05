import { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { formatCurrency } from '../constants/crm';

const BUDGET_CATEGORIES = [
  'Total Business',
  'Meta Ads',
  'Salaries',
  'Software & Hosting',
  'Operational',
  'Marketing',
  'Office',
  'Other',
];

export default function BudgetPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [budgets, setBudgets] = useState([]);
  const [totalActualExpenses, setTotalActualExpenses] = useState(0);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    category: 'Meta Ads',
    plannedAmount: '',
    alertThresholdPct: 80,
    notes: '',
  });

  const loadBudgets = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest(`/budgets?month=${month}`);
      setBudgets(res.budgets || []);
      setTotalActualExpenses(res.totalActualExpenses || 0);
    } catch (err) {
      setError(err.message);
    }
  }, [month]);

  useEffect(() => {
    loadBudgets();
  }, [loadBudgets]);

  async function handleSave(e) {
    e.preventDefault();
    try {
      await apiRequest('/budgets', {
        method: 'POST',
        body: {
          ...form,
          month,
          plannedAmount: Number(form.plannedAmount),
          alertThresholdPct: Number(form.alertThresholdPct) || 80,
        },
      });
      setShowModal(false);
      loadBudgets();
    } catch (err) {
      setError(err.message);
    }
  }

  const alertsCount = budgets.filter((b) => b.alertStatus !== 'OK').length;
  const totalPlanned = budgets
    .filter((b) => b.category !== 'Total Business')
    .reduce((s, b) => s + b.plannedAmount, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Budget Management</h1>
          <p className="page-subtitle">
            Monthly planned vs actual spending across Meta Ads, Salaries, Hosting, and Operations.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          <input type="month" className="form-input" style={{ width: 'auto' }} value={month} onChange={(e) => setMonth(e.target.value)} />
          <button type="button" className="btn btn-primary" onClick={() => setShowModal(true)}>
            <Plus size={16} /> Set Budget
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="kpi-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="card kpi-card">
          <div className="kpi-label">Category Budgets ({month})</div>
          <div className="kpi-value">{formatCurrency(totalPlanned)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Actual Expenses ({month})</div>
          <div className="kpi-value">{formatCurrency(totalActualExpenses)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Budget Alerts</div>
          <div className="kpi-value" style={{ color: alertsCount > 0 ? 'var(--danger)' : 'var(--success)' }}>
            {alertsCount}
          </div>
        </div>
      </div>

      {budgets.length > 0 && (
        <div className="card" style={{ marginBottom: '1.25rem' }}>
          <h3 className="chart-title">Planned vs Actual Spending</h3>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={budgets}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#52525b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52525b' }} />
                <Tooltip />
                <Bar dataKey="plannedAmount" name="Planned" fill="#a1a1aa" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actualAmount" name="Actual" fill="#09090b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="card">
        {budgets.length === 0 ? (
          <p className="empty-hint">No budgets configured for {month}. Click &ldquo;Set Budget&rdquo; to add one.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Planned</th>
                  <th>Actual</th>
                  <th>Remaining</th>
                  <th>Utilization</th>
                  <th>Alert</th>
                </tr>
              </thead>
              <tbody>
                {budgets.map((b) => (
                  <tr key={b._id}>
                    <td style={{ fontWeight: 600 }}>{b.category}</td>
                    <td>{formatCurrency(b.plannedAmount)}</td>
                    <td>{formatCurrency(b.actualAmount)}</td>
                    <td style={{ color: b.remainingAmount < 0 ? 'var(--danger)' : 'inherit', fontWeight: 600 }}>
                      {formatCurrency(b.remainingAmount)}
                    </td>
                    <td>{b.utilizationPct}%</td>
                    <td>
                      <span
                        className={
                          b.alertStatus === 'EXCEEDED'
                            ? 'badge badge-danger'
                            : b.alertStatus === 'WARNING'
                            ? 'badge badge-warning'
                            : 'badge badge-success'
                        }
                      >
                        {b.alertStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Set Monthly Budget ({month})</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleSave}>
              <div className="form-group">
                <label className="form-label">Category *</label>
                <select className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {BUDGET_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Planned Budget (INR) *</label>
                  <input type="number" className="form-input" required value={form.plannedAmount} onChange={(e) => setForm({ ...form, plannedAmount: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Alert Threshold (%)</label>
                  <input type="number" min="1" max="100" className="form-input" value={form.alertThresholdPct} onChange={(e) => setForm({ ...form, alertThresholdPct: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Notes</label>
                <input className="form-input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Budget</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
