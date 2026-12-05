import { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { formatCurrency, isSuperAdmin } from '../constants/crm';
import { useAuth } from '../context/AuthContext';

const EXPENSE_CATEGORIES = [
  'Meta Ads',
  'Salaries',
  'Software & Hosting',
  'Operational',
  'Marketing',
  'Office',
  'Other',
];

export default function FinancePage() {
  const { user } = useAuth();
  const superAdmin = isSuperAdmin(user);

  const [tab, setTab] = useState('overview');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [summaryData, setSummaryData] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [clients, setClients] = useState([]);
  const [error, setError] = useState('');

  const [showExpModal, setShowExpModal] = useState(false);
  const [expForm, setExpForm] = useState({
    title: '',
    category: 'Operational',
    amount: '',
    date: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Bank Transfer',
    vendor: '',
    notes: '',
  });

  const [showInvModal, setShowInvModal] = useState(false);
  const [invForm, setInvForm] = useState({
    type: 'Invoice',
    clientId: '',
    taxRate: 18,
    dueDate: '',
    description: 'Software Implementation & License',
    quantity: 1,
    rate: '',
  });

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [sumRes, expRes, invRes, payRes, cliRes] = await Promise.all([
        apiRequest(`/finance/summary?month=${month}`),
        apiRequest(`/finance/expenses?month=${month}`),
        apiRequest('/finance/invoices'),
        apiRequest('/finance/payments'),
        apiRequest('/clients?limit=200'),
      ]);
      setSummaryData(sumRes);
      setExpenses(expRes.expenses || []);
      setInvoices(invRes.invoices || []);
      setPayments(payRes.payments || []);
      setClients(cliRes.clients || []);
    } catch (err) {
      setError(err.message);
    }
  }, [month]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateExpense(e) {
    e.preventDefault();
    try {
      await apiRequest('/finance/expenses', {
        method: 'POST',
        body: { ...expForm, amount: Number(expForm.amount) },
      });
      setShowExpModal(false);
      setExpForm({
        title: '',
        category: 'Operational',
        amount: '',
        date: new Date().toISOString().slice(0, 10),
        paymentMethod: 'Bank Transfer',
        vendor: '',
        notes: '',
      });
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteExpense(id) {
    try {
      await apiRequest(`/finance/expenses/${id}`, { method: 'DELETE' });
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateInvoice(e) {
    e.preventDefault();
    try {
      await apiRequest('/finance/invoices', {
        method: 'POST',
        body: {
          type: invForm.type,
          clientId: invForm.clientId,
          taxRate: Number(invForm.taxRate) || 0,
          dueDate: invForm.dueDate || null,
          items: [
            {
              description: invForm.description,
              quantity: Number(invForm.quantity) || 1,
              rate: Number(invForm.rate) || 0,
            },
          ],
        },
      });
      setShowInvModal(false);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function updateInvoiceStatus(id, status) {
    try {
      await apiRequest(`/finance/invoices/${id}`, { method: 'PATCH', body: { status } });
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  const s = summaryData?.summary || {
    monthlyIncome: 0,
    monthlyExpenses: 0,
    netProfit: 0,
    totalOutstanding: 0,
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Finance &amp; Accounting</h1>
          <p className="page-subtitle">
            Monthly P&amp;L, cash flow, expense categories, invoices, and receivables.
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
          <button type="button" className="btn btn-secondary" onClick={() => setShowExpModal(true)}>
            <Plus size={16} /> Add Expense
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setShowInvModal(true)}>
            <Plus size={16} /> New Invoice / Quote
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        {[
          { id: 'overview', label: 'P&L & Cash Flow' },
          { id: 'expenses', label: `Expenses (${expenses.length})` },
          { id: 'invoices', label: `Invoices & Quotes (${invoices.length})` },
          { id: 'payments', label: `Payment History (${payments.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`btn ${tab === t.id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <div className="kpi-grid" style={{ marginBottom: '1.25rem' }}>
            <div className="card kpi-card">
              <div className="kpi-label">Monthly Income ({month})</div>
              <div className="kpi-value">{formatCurrency(s.monthlyIncome)}</div>
            </div>
            <div className="card kpi-card">
              <div className="kpi-label">Monthly Expenses</div>
              <div className="kpi-value">{formatCurrency(s.monthlyExpenses)}</div>
            </div>
            <div className="card kpi-card">
              <div className="kpi-label">Net Profit / Loss</div>
              <div className="kpi-value" style={{ color: s.netProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                {formatCurrency(s.netProfit)}
              </div>
            </div>
            <div className="card kpi-card">
              <div className="kpi-label">Outstanding Receivables</div>
              <div className="kpi-value">{formatCurrency(s.totalOutstanding)}</div>
            </div>
          </div>

          <div className="charts-grid">
            <div className="card">
              <h3 className="chart-title">6-Month Cash Flow (Inflow vs Outflow)</h3>
              <div style={{ width: '100%', height: 260 }}>
                <ResponsiveContainer>
                  <BarChart data={summaryData?.cashFlow || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#52525b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#52525b' }} />
                    <Tooltip />
                    <Bar dataKey="inflow" name="Inflow" fill="#09090b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="outflow" name="Outflow" fill="#a1a1aa" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <h3 className="chart-title">Expenses by Category ({month})</h3>
              {(summaryData?.expenseByCategory || []).length === 0 ? (
                <p className="empty-hint">No expenses recorded for {month}.</p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summaryData.expenseByCategory.map((e) => (
                        <tr key={e.category}>
                          <td style={{ fontWeight: 600 }}>{e.category}</td>
                          <td>{formatCurrency(e.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {tab === 'expenses' && (
        <div className="card">
          {expenses.length === 0 ? (
            <p className="empty-hint">No expenses recorded for {month}.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Vendor</th>
                    <th>Method</th>
                    <th>Amount</th>
                    {superAdmin && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((ex) => (
                    <tr key={ex._id}>
                      <td>{new Date(ex.date).toLocaleDateString()}</td>
                      <td style={{ fontWeight: 600 }}>{ex.title}</td>
                      <td><span className="badge">{ex.category}</span></td>
                      <td>{ex.vendor || '—'}</td>
                      <td>{ex.paymentMethod}</td>
                      <td style={{ fontWeight: 600 }}>{formatCurrency(ex.amount)}</td>
                      {superAdmin && (
                        <td>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleDeleteExpense(ex._id)}>
                            <Trash2 size={15} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'invoices' && (
        <div className="card">
          {invoices.length === 0 ? (
            <p className="empty-hint">No invoices or quotations yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Number</th>
                    <th>Type</th>
                    <th>Client</th>
                    <th>Subtotal</th>
                    <th>Tax</th>
                    <th>Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv._id}>
                      <td style={{ fontWeight: 600 }}>{inv.invoiceNumber}</td>
                      <td>{inv.type}</td>
                      <td>{inv.client?.name || '—'}</td>
                      <td>{formatCurrency(inv.subtotal)}</td>
                      <td>{formatCurrency(inv.taxAmount)} ({inv.taxRate}%)</td>
                      <td style={{ fontWeight: 600 }}>{formatCurrency(inv.totalAmount)}</td>
                      <td>
                        <select
                          className="form-select"
                          style={{ width: 'auto', padding: '0.25rem 0.5rem', fontSize: '0.8rem' }}
                          value={inv.status}
                          onChange={(e) => updateInvoiceStatus(inv._id, e.target.value)}
                        >
                          {['Draft', 'Sent', 'Partial', 'Paid', 'Overdue', 'Cancelled'].map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'payments' && (
        <div className="card">
          {payments.length === 0 ? (
            <p className="empty-hint">No payments recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Package</th>
                    <th>Method</th>
                    <th>Reference</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p._id}>
                      <td>{new Date(p.paidAt).toLocaleDateString()}</td>
                      <td>{p.lead?.name || '—'}</td>
                      <td>{p.deal?.packageName || '—'}</td>
                      <td>{p.method}</td>
                      <td>{p.referenceId || '—'}</td>
                      <td style={{ fontWeight: 600 }}>{formatCurrency(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {showExpModal && (
        <div className="modal-backdrop" onClick={() => setShowExpModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Record Expense</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowExpModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateExpense}>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Title *</label>
                  <input className="form-input" required value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Category *</label>
                  <select className="form-select" value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}>
                    {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Amount (INR) *</label>
                  <input type="number" step="0.01" className="form-input" required value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Date</label>
                  <input type="date" className="form-input" value={expForm.date} onChange={(e) => setExpForm({ ...expForm, date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Vendor</label>
                  <input className="form-input" value={expForm.vendor} onChange={(e) => setExpForm({ ...expForm, vendor: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Method</label>
                  <select className="form-select" value={expForm.paymentMethod} onChange={(e) => setExpForm({ ...expForm, paymentMethod: e.target.value })}>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="Card">Card</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowExpModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Expense</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showInvModal && (
        <div className="modal-backdrop" onClick={() => setShowInvModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Create Invoice / Quotation</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowInvModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateInvoice}>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Document Type</label>
                  <select className="form-select" value={invForm.type} onChange={(e) => setInvForm({ ...invForm, type: e.target.value })}>
                    <option value="Invoice">Invoice</option>
                    <option value="Quotation">Quotation</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Client *</label>
                  <select className="form-select" required value={invForm.clientId} onChange={(e) => setInvForm({ ...invForm, clientId: e.target.value })}>
                    <option value="">Select client...</option>
                    {clients.map((c) => <option key={c._id} value={c._id}>{c.name} ({c.phone})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Item Description *</label>
                  <input className="form-input" required value={invForm.description} onChange={(e) => setInvForm({ ...invForm, description: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Unit Rate (INR) *</label>
                  <input type="number" className="form-input" required value={invForm.rate} onChange={(e) => setInvForm({ ...invForm, rate: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Quantity</label>
                  <input type="number" min="1" className="form-input" value={invForm.quantity} onChange={(e) => setInvForm({ ...invForm, quantity: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">GST / Tax (%)</label>
                  <input type="number" min="0" max="100" className="form-input" value={invForm.taxRate} onChange={(e) => setInvForm({ ...invForm, taxRate: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowInvModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Generate</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
