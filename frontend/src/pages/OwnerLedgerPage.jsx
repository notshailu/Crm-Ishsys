import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { formatCurrency } from '../constants/crm';
import { useDebounce } from '../hooks/useDebounce';

export default function OwnerLedgerPage() {
  const [summary, setSummary] = useState({
    totalProjectValue: 0,
    totalEarned: 0,
    totalRemaining: 0,
    totalExpenses: 0,
    netProfit: 0,
    projectsCount: 0,
  });
  const [rows, setRows] = useState([]);
  const [recentPayments, setRecentPayments] = useState([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({
    projectName: '',
    clientName: '',
    clientPhone: '',
    totalValue: '',
    paidAmount: '',
    paymentMethod: 'UPI',
    referenceId: '',
    deliveryStatus: 'In Progress',
    notes: '',
  });

  const [payRow, setPayRow] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', method: 'UPI', referenceId: '' });

  const [editRow, setEditRow] = useState(null);
  const [editForm, setEditForm] = useState({
    title: '',
    totalValue: '',
    earnedAmount: '',
    deliveryStatus: 'In Progress',
  });

  const loadLedger = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/finance/owner-ledger');
      setSummary(res.summary || {});
      setRows(res.rows || []);
      setRecentPayments(res.recentPayments || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  async function handleAddEntry(e) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/finance/owner-ledger/entry', {
        method: 'POST',
        body: {
          ...addForm,
          totalValue: Number(addForm.totalValue) || 0,
          paidAmount: Number(addForm.paidAmount) || 0,
        },
      });
      setShowAdd(false);
      setAddForm({
        projectName: '',
        clientName: '',
        clientPhone: '',
        totalValue: '',
        paidAmount: '',
        paymentMethod: 'UPI',
        referenceId: '',
        deliveryStatus: 'In Progress',
        notes: '',
      });
      loadLedger();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRecordPayment(e) {
    e.preventDefault();
    if (!payRow) return;
    setError('');
    try {
      if (payRow.dealId) {
        await apiRequest(`/deals/${payRow.dealId}/payments`, {
          method: 'POST',
          body: {
            amount: Number(payForm.amount),
            method: payForm.method,
            referenceId: payForm.referenceId,
          },
        });
      } else if (payRow.projectId) {
        await apiRequest('/finance/owner-ledger/entry', {
          method: 'PATCH',
          body: {
            projectId: payRow.projectId,
            earnedAmount: (payRow.earnedAmount || 0) + (Number(payForm.amount) || 0),
          },
        });
      }
      setPayRow(null);
      setPayForm({ amount: '', method: 'UPI', referenceId: '' });
      loadLedger();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editRow) return;
    setError('');
    try {
      await apiRequest('/finance/owner-ledger/entry', {
        method: 'PATCH',
        body: {
          dealId: editRow.dealId,
          projectId: editRow.projectId,
          title: editForm.title,
          totalValue: Number(editForm.totalValue) || 0,
          earnedAmount: Number(editForm.earnedAmount) || 0,
          deliveryStatus: editForm.deliveryStatus,
        },
      });
      setEditRow(null);
      loadLedger();
    } catch (err) {
      setError(err.message);
    }
  }

  const filteredRows = rows.filter((r) => {
    if (statusFilter !== 'all' && r.paymentStatus !== statusFilter) return false;
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      return (
        r.title.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q) ||
        r.clientPhone.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Earnings &amp; Project Ledger</h1>
          <p className="page-subtitle">
            Complete admin overview of total earnings, project values, remaining receivables, and expenses.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowAdd(true)}>
          <Plus size={16} /> Add Project / Earning
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="kpi-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="card kpi-card">
          <div className="kpi-label">Total Earned (Collected)</div>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            {formatCurrency(summary.totalEarned)}
          </div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Total Project Value</div>
          <div className="kpi-value">{formatCurrency(summary.totalProjectValue)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Remaining Receivable</div>
          <div className="kpi-value" style={{ color: summary.totalRemaining > 0 ? 'var(--warning)' : 'inherit' }}>
            {formatCurrency(summary.totalRemaining)}
          </div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Total Expenses</div>
          <div className="kpi-value">{formatCurrency(summary.totalExpenses)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Net Profit (Cash)</div>
          <div className="kpi-value" style={{ color: summary.netProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}>
            {formatCurrency(summary.netProfit)}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div className="filter-bar" style={{ gridTemplateColumns: '2fr 1fr' }}>
          <div className="search-input-wrap">
            <Search size={15} className="search-icon" />
            <input
              className="form-input"
              style={{ paddingLeft: '2.1rem' }}
              placeholder="Search project, client name, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Payment Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Partial">Partial</option>
            <option value="Paid">Paid</option>
          </select>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <h3 className="chart-title">Projects &amp; Deals Financial Breakdown ({filteredRows.length})</h3>
        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading ledger...</p>
        ) : filteredRows.length === 0 ? (
          <p className="empty-hint">No projects or deals recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Project / Package</th>
                  <th>Client</th>
                  <th>Total Value</th>
                  <th>Earned (Paid)</th>
                  <th>Remaining</th>
                  <th>Payment Status</th>
                  <th>Delivery</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.title}</td>
                    <td>
                      <div>{r.clientName}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)' }}>{r.clientPhone}</div>
                    </td>
                    <td>{formatCurrency(r.totalValue)}</td>
                    <td style={{ fontWeight: 600, color: 'var(--success)' }}>{formatCurrency(r.earnedAmount)}</td>
                    <td style={{ fontWeight: 600, color: r.remainingAmount > 0 ? 'var(--warning)' : 'inherit' }}>
                      {formatCurrency(r.remainingAmount)}
                    </td>
                    <td>
                      <span
                        className={
                          r.paymentStatus === 'Paid'
                            ? 'badge badge-success'
                            : r.paymentStatus === 'Partial'
                            ? 'badge badge-warning'
                            : 'badge badge-danger'
                        }
                      >
                        {r.paymentStatus}
                      </span>
                    </td>
                    <td><span className="badge">{r.deliveryStatus}</span></td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditRow(r);
                            setEditForm({
                              title: r.title,
                              totalValue: String(r.totalValue),
                              earnedAmount: String(r.earnedAmount),
                              deliveryStatus: r.deliveryStatus || 'In Progress',
                            });
                          }}
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        {r.remainingAmount > 0 && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              setPayRow(r);
                              setPayForm({ amount: String(r.remainingAmount), method: 'UPI', referenceId: '' });
                            }}
                          >
                            + Payment
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h3 className="chart-title">Recent Payments Received ({recentPayments.length})</h3>
        {recentPayments.length === 0 ? (
          <p className="empty-hint">No payments recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Client</th>
                  <th>Project / Package</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Amount Earned</th>
                </tr>
              </thead>
              <tbody>
                {recentPayments.map((p) => (
                  <tr key={p._id}>
                    <td>{new Date(p.paidAt).toLocaleDateString()}</td>
                    <td style={{ fontWeight: 600 }}>{p.client?.name || p.lead?.name || '—'}</td>
                    <td>{p.deal?.packageName || '—'}</td>
                    <td>{p.method}</td>
                    <td>{p.referenceId || '—'}</td>
                    <td style={{ fontWeight: 600, color: 'var(--success)' }}>{formatCurrency(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdd && (
        <div className="modal-backdrop" onClick={() => setShowAdd(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Add Project &amp; Earning</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAdd(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddEntry}>
              <div className="form-group">
                <label className="form-label">Project / Software Name *</label>
                <input className="form-input" required placeholder="e.g., Taxi Dispatch App" value={addForm.projectName} onChange={(e) => setAddForm({ ...addForm, projectName: e.target.value })} />
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Client Name *</label>
                  <input className="form-input" required value={addForm.clientName} onChange={(e) => setAddForm({ ...addForm, clientName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Client Phone *</label>
                  <input className="form-input" required value={addForm.clientPhone} onChange={(e) => setAddForm({ ...addForm, clientPhone: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Total Project Value (INR) *</label>
                  <input type="number" className="form-input" required value={addForm.totalValue} onChange={(e) => setAddForm({ ...addForm, totalValue: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Amount Paid / Advance (INR)</label>
                  <input type="number" className="form-input" value={addForm.paidAmount} onChange={(e) => setAddForm({ ...addForm, paidAmount: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Payment Method</label>
                  <select className="form-select" value={addForm.paymentMethod} onChange={(e) => setAddForm({ ...addForm, paymentMethod: e.target.value })}>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card">Card</option>
                    <option value="Razorpay">Razorpay</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Delivery Status</label>
                  <select className="form-select" value={addForm.deliveryStatus} onChange={(e) => setAddForm({ ...addForm, deliveryStatus: e.target.value })}>
                    <option value="Not Started">Not Started</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Testing">Testing</option>
                    <option value="Delivered">Delivered</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Entry</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {payRow && (
        <div className="modal-backdrop" onClick={() => setPayRow(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Record Payment — {payRow.title}</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPayRow(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleRecordPayment}>
              <div className="form-group">
                <label className="form-label">Amount (Remaining: {formatCurrency(payRow.remainingAmount)}) *</label>
                <input type="number" className="form-input" required max={payRow.remainingAmount} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Method</label>
                  <select className="form-select" value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card">Card</option>
                    <option value="Razorpay">Razorpay</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Reference / UTR</label>
                  <input className="form-input" value={payForm.referenceId} onChange={(e) => setPayForm({ ...payForm, referenceId: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setPayRow(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Record Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {editRow && (
        <div className="modal-backdrop" onClick={() => setEditRow(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Edit Project / Earning — {editRow.title}</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditRow(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit}>
              <div className="form-group">
                <label className="form-label">Project / Package Name *</label>
                <input
                  className="form-input"
                  required
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                />
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Total Value (INR) *</label>
                  <input
                    type="number"
                    className="form-input"
                    required
                    value={editForm.totalValue}
                    onChange={(e) => setEditForm({ ...editForm, totalValue: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Amount Earned / Paid (INR) *</label>
                  <input
                    type="number"
                    className="form-input"
                    required
                    value={editForm.earnedAmount}
                    onChange={(e) => setEditForm({ ...editForm, earnedAmount: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Delivery Status</label>
                <select
                  className="form-select"
                  value={editForm.deliveryStatus}
                  onChange={(e) => setEditForm({ ...editForm, deliveryStatus: e.target.value })}
                >
                  <option value="Not Started">Not Started</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Testing">Testing</option>
                  <option value="Delivered">Delivered</option>
                  <option value="On Hold">On Hold</option>
                </select>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditRow(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
