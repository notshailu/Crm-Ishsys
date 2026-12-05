import { useCallback, useEffect, useState } from 'react';
import { Calculator, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { apiRequest } from '../services/api';
import { formatCurrency } from '../constants/crm';

export default function ProfitCalculatorPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [form, setForm] = useState({
    revenue: 0,
    adsExpense: 0,
    internSalaries: 0,
    incentives: 0,
    softwareHosting: 0,
    operational: 0,
    otherItems: [],
    notes: '',
  });
  const [suggestions, setSuggestions] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadSheet = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest(`/finance/monthly-sheet?month=${month}`);
      const s = res.sheet || {};
      setForm({
        revenue: s.revenue || 0,
        adsExpense: s.adsExpense || 0,
        internSalaries: s.internSalaries || 0,
        incentives: s.incentives || 0,
        softwareHosting: s.softwareHosting || 0,
        operational: s.operational || 0,
        otherItems: s.otherItems || [],
        notes: s.notes || '',
      });
      setSuggestions(res.crmSuggestions || null);
      setHistory(res.history || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadSheet();
  }, [loadSheet]);

  function applyCrmSuggestions() {
    if (!suggestions) return;
    setForm((prev) => ({
      ...prev,
      revenue: suggestions.revenue || prev.revenue,
      adsExpense: suggestions.adsExpense || prev.adsExpense,
      internSalaries: suggestions.internSalaries || prev.internSalaries,
      incentives: suggestions.incentives || prev.incentives,
    }));
    setNotice('Pre-filled from CRM payments, payroll & Meta Ads expenses. Review and click Save.');
  }

  function addOtherItem() {
    setForm((prev) => ({
      ...prev,
      otherItems: [...prev.otherItems, { title: '', amount: 0 }],
    }));
  }

  function updateOtherItem(idx, key, val) {
    setForm((prev) => ({
      ...prev,
      otherItems: prev.otherItems.map((item, i) =>
        i === idx ? { ...item, [key]: key === 'amount' ? Number(val) || 0 : val } : item
      ),
    }));
  }

  function removeOtherItem(idx) {
    setForm((prev) => ({
      ...prev,
      otherItems: prev.otherItems.filter((_, i) => i !== idx),
    }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/finance/monthly-sheet', {
        method: 'PUT',
        body: { month, ...form },
      });
      setNotice(`Saved monthly expense & profit sheet for ${month}.`);
      loadSheet();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Live calculator values
  const rev = Number(form.revenue) || 0;
  const ads = Number(form.adsExpense) || 0;
  const salaries = Number(form.internSalaries) || 0;
  const inc = Number(form.incentives) || 0;
  const sw = Number(form.softwareHosting) || 0;
  const ops = Number(form.operational) || 0;
  const otherSum = (form.otherItems || []).reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const totalExpenses = ads + salaries + inc + sw + ops + otherSum;
  const netProfit = rev - totalExpenses;
  const marginPct = rev > 0 ? ((netProfit / rev) * 100).toFixed(1) : '0.0';

  const breakdownRows = [
    { label: 'Ads Spend (Meta / Google)', amount: ads },
    { label: 'Intern & Team Salaries', amount: salaries },
    { label: 'Incentives & Bonuses', amount: inc },
    { label: 'Software & Hosting', amount: sw },
    { label: 'Office & Operational', amount: ops },
    { label: 'Other Custom Expenses', amount: otherSum },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Monthly Expenses &amp; Profit Calculator</h1>
          <p className="page-subtitle">
            Enter monthly Ads, Intern Salaries, Incentives &amp; Operations to calculate and save Net Profit.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="month"
            className="form-input"
            style={{ width: 'auto' }}
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
          {suggestions && (
            <button type="button" className="btn btn-secondary" onClick={applyCrmSuggestions}>
              <RefreshCw size={15} /> Auto-Fill from CRM
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="kpi-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="card kpi-card">
          <div className="kpi-label">Monthly Revenue</div>
          <div className="kpi-value">{formatCurrency(rev)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Total Monthly Expenses</div>
          <div className="kpi-value">{formatCurrency(totalExpenses)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Net Profit / Loss</div>
          <div className="kpi-value" style={{ color: netProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}>
            {formatCurrency(netProfit)}
          </div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Profit Margin</div>
          <div className="kpi-value" style={{ color: netProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}>
            {marginPct}%
          </div>
        </div>
      </div>

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Loading monthly sheet...</p>
      ) : (
        <form onSubmit={handleSave} className="charts-grid" style={{ marginBottom: '1.25rem', alignItems: 'start' }}>
          <div className="card">
            <h3 className="chart-title">Monthly Revenue &amp; Expense Inputs ({month})</h3>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label">Monthly Revenue / Earnings (INR)</label>
                <input
                  type="number"
                  min="0"
                  className="form-input"
                  value={form.revenue}
                  onChange={(e) => setForm({ ...form, revenue: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Ads Spend (Meta / Google) (INR)</label>
                <input
                  type="number"
                  min="0"
                  className="form-input"
                  value={form.adsExpense}
                  onChange={(e) => setForm({ ...form, adsExpense: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Intern &amp; Staff Salaries (INR)</label>
                <input
                  type="number"
                  min="0"
                  className="form-input"
                  value={form.internSalaries}
                  onChange={(e) => setForm({ ...form, internSalaries: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Incentives &amp; Bonuses (INR)</label>
                <input
                  type="number"
                  min="0"
                  className="form-input"
                  value={form.incentives}
                  onChange={(e) => setForm({ ...form, incentives: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Software &amp; Hosting (INR)</label>
                <input
                  type="number"
                  min="0"
                  className="form-input"
                  value={form.softwareHosting}
                  onChange={(e) => setForm({ ...form, softwareHosting: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Office &amp; Operational (INR)</label>
                <input
                  type="number"
                  min="0"
                  className="form-input"
                  value={form.operational}
                  onChange={(e) => setForm({ ...form, operational: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0.5rem 0' }}>
              <span className="form-label">Other Custom Expenses</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addOtherItem}>
                <Plus size={14} /> Add Expense Item
              </button>
            </div>

            {form.otherItems.map((item, idx) => (
              <div key={idx} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem', alignItems: 'center' }}>
                <input
                  className="form-input"
                  placeholder="Expense name (e.g., Internet, Freelancer)"
                  value={item.title}
                  onChange={(e) => updateOtherItem(idx, 'title', e.target.value)}
                />
                <input
                  type="number"
                  min="0"
                  className="form-input"
                  style={{ maxWidth: 140 }}
                  placeholder="Amount"
                  value={item.amount}
                  onChange={(e) => updateOtherItem(idx, 'amount', e.target.value)}
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeOtherItem(idx)}>
                  <Trash2 size={15} style={{ color: 'var(--danger)' }} />
                </button>
              </div>
            ))}

            <div className="form-group" style={{ marginTop: '0.75rem' }}>
              <label className="form-label">Notes</label>
              <textarea
                className="form-textarea"
                rows={2}
                placeholder="Notes for this month..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Saving...' : `Save ${month} Sheet`}
            </button>
          </div>

          <div className="card">
            <h3 className="chart-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Calculator size={18} /> Live Profit Breakdown ({month})
            </h3>
            <table className="table" style={{ marginBottom: '1rem' }}>
              <tbody>
                {breakdownRows.map((row) => {
                  const pct = totalExpenses > 0 ? ((row.amount / totalExpenses) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={row.label}>
                      <td>{row.label}</td>
                      <td style={{ color: 'var(--text-subtle)', fontSize: '0.78rem' }}>{pct}%</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatCurrency(row.amount)}</td>
                    </tr>
                  );
                })}
                <tr>
                  <td><strong>Total Expenses</strong></td>
                  <td />
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatCurrency(totalExpenses)}</td>
                </tr>
                <tr>
                  <td><strong>Monthly Revenue</strong></td>
                  <td />
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatCurrency(rev)}</td>
                </tr>
                <tr>
                  <td><strong>Net Profit / Loss</strong></td>
                  <td style={{ fontSize: '0.78rem', fontWeight: 600 }}>{marginPct}%</td>
                  <td
                    style={{
                      textAlign: 'right',
                      fontWeight: 700,
                      fontSize: '1.05rem',
                      color: netProfit >= 0 ? 'var(--success)' : 'var(--danger)',
                    }}
                  >
                    {formatCurrency(netProfit)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </form>
      )}

      <div className="card">
        <h3 className="chart-title">Saved Monthly Sheets ({history.length})</h3>
        {history.length === 0 ? (
          <p className="empty-hint">No saved monthly sheets yet. Enter your figures above and click Save.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Revenue</th>
                  <th>Ads</th>
                  <th>Salaries</th>
                  <th>Incentives</th>
                  <th>Total Expenses</th>
                  <th>Net Profit</th>
                  <th>Margin</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h._id} style={{ cursor: 'pointer' }} onClick={() => setMonth(h.month)}>
                    <td style={{ fontWeight: 600 }}>{h.month}</td>
                    <td>{formatCurrency(h.revenue)}</td>
                    <td>{formatCurrency(h.adsExpense)}</td>
                    <td>{formatCurrency(h.internSalaries)}</td>
                    <td>{formatCurrency(h.incentives)}</td>
                    <td>{formatCurrency(h.totalExpenses)}</td>
                    <td style={{ fontWeight: 700, color: h.netProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                      {formatCurrency(h.netProfit)}
                    </td>
                    <td>{h.profitMarginPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
