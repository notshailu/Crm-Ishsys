import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { formatCurrency } from '../constants/crm';

export default function SalesPage() {
  const [deals, setDeals] = useState([]);
  const [summary, setSummary] = useState({
    totalRevenue: 0,
    totalCollected: 0,
    totalRemaining: 0,
    totalCommission: 0,
  });
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showDealModal, setShowDealModal] = useState(false);
  const [dealForm, setDealForm] = useState({
    leadId: '',
    packageName: '',
    dealAmount: '',
    advancePayment: '',
    paymentMethod: 'UPI',
    referenceId: '',
  });

  const [payDeal, setPayDeal] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', method: 'UPI', referenceId: '' });

  async function loadData() {
    setLoading(true);
    try {
      const [dealsRes, leadsRes] = await Promise.all([
        apiRequest('/deals'),
        apiRequest('/leads?limit=200'),
      ]);
      setDeals(dealsRes.deals || []);
      setSummary(dealsRes.summary || {});
      setLeads(leadsRes.leads || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleCreateDeal(e) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/deals', {
        method: 'POST',
        body: {
          ...dealForm,
          dealAmount: Number(dealForm.dealAmount),
          advancePayment: Number(dealForm.advancePayment) || 0,
        },
      });
      setShowDealModal(false);
      setDealForm({
        leadId: '',
        packageName: '',
        dealAmount: '',
        advancePayment: '',
        paymentMethod: 'UPI',
        referenceId: '',
      });
      loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddPayment(e) {
    e.preventDefault();
    if (!payDeal) return;
    setError('');
    try {
      await apiRequest(`/deals/${payDeal._id}/payments`, {
        method: 'POST',
        body: {
          amount: Number(payForm.amount),
          method: payForm.method,
          referenceId: payForm.referenceId,
        },
      });
      setPayDeal(null);
      setPayForm({ amount: '', method: 'UPI', referenceId: '' });
      loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Sales &amp; Revenue</h1>
          <p className="page-subtitle">
            Track software packages sold, advance payments, receivables, and commissions.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowDealModal(true)}>
          <Plus size={16} /> Record Sale
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="kpi-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="card kpi-card">
          <div className="kpi-label">Total Deal Value</div>
          <div className="kpi-value">{formatCurrency(summary.totalRevenue)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Advance / Collected</div>
          <div className="kpi-value">{formatCurrency(summary.totalCollected)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Remaining Receivable</div>
          <div className="kpi-value">{formatCurrency(summary.totalRemaining)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Executive Commission</div>
          <div className="kpi-value">{formatCurrency(summary.totalCommission)}</div>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading deals...</p>
        ) : deals.length === 0 ? (
          <p className="empty-hint">No deals recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Software Package</th>
                  <th>Executive</th>
                  <th>Deal Amount</th>
                  <th>Paid</th>
                  <th>Remaining</th>
                  <th>Status</th>
                  <th>Commission</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {deals.map((d) => (
                  <tr key={d._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{d.lead?.name || '—'}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>{d.lead?.phone}</div>
                    </td>
                    <td>{d.packageName}</td>
                    <td>{d.executive?.name || '—'}</td>
                    <td>{formatCurrency(d.dealAmount)}</td>
                    <td>{formatCurrency(d.advancePayment)}</td>
                    <td>{formatCurrency(d.remainingPayment)}</td>
                    <td>
                      <span
                        className={
                          d.paymentStatus === 'Paid'
                            ? 'badge badge-success'
                            : d.paymentStatus === 'Partial'
                            ? 'badge badge-warning'
                            : 'badge badge-danger'
                        }
                      >
                        {d.paymentStatus}
                      </span>
                    </td>
                    <td>{formatCurrency(d.commissionAmount)}</td>
                    <td>
                      {d.remainingPayment > 0 && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setPayDeal(d);
                            setPayForm({ amount: String(d.remainingPayment), method: 'UPI', referenceId: '' });
                          }}
                        >
                          Add Payment
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showDealModal && (
        <div className="modal-backdrop" onClick={() => setShowDealModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Record New Sale</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowDealModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateDeal}>
              <div className="form-group">
                <label className="form-label">Lead *</label>
                <select className="form-select" required value={dealForm.leadId} onChange={(e) => setDealForm({ ...dealForm, leadId: e.target.value })}>
                  <option value="">Select lead...</option>
                  {leads.map((l) => (
                    <option key={l._id} value={l._id}>{l.name} ({l.phone})</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Software Package *</label>
                <input className="form-input" required placeholder="e.g., Ishsys ERP Pro Annual" value={dealForm.packageName} onChange={(e) => setDealForm({ ...dealForm, packageName: e.target.value })} />
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Deal Amount (INR) *</label>
                  <input type="number" className="form-input" required value={dealForm.dealAmount} onChange={(e) => setDealForm({ ...dealForm, dealAmount: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Advance Payment (INR)</label>
                  <input type="number" className="form-input" value={dealForm.advancePayment} onChange={(e) => setDealForm({ ...dealForm, advancePayment: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Payment Method</label>
                  <select className="form-select" value={dealForm.paymentMethod} onChange={(e) => setDealForm({ ...dealForm, paymentMethod: e.target.value })}>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card">Card</option>
                    <option value="Razorpay">Razorpay</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Reference / UTR</label>
                  <input className="form-input" value={dealForm.referenceId} onChange={(e) => setDealForm({ ...dealForm, referenceId: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowDealModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Deal</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {payDeal && (
        <div className="modal-backdrop" onClick={() => setPayDeal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Record Payment — {payDeal.lead?.name}</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPayDeal(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddPayment}>
              <div className="form-group">
                <label className="form-label">Amount (INR) *</label>
                <input type="number" className="form-input" required max={payDeal.remainingPayment} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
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
                  <label className="form-label">Reference ID</label>
                  <input className="form-input" value={payForm.referenceId} onChange={(e) => setPayForm({ ...payForm, referenceId: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setPayDeal(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Record Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
