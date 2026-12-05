import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { formatCurrency } from '../constants/crm';
import { useDebounce } from '../hooks/useDebounce';

export default function ClientsPage() {
  const [clients, setClients] = useState([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: '',
    companyName: '',
    phone: '',
    email: '',
    city: '',
    gstNumber: '',
    address: '',
  });

  const [detail, setDetail] = useState(null);

  const loadClients = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      const res = await apiRequest(`/clients?${params.toString()}`);
      setClients(res.clients || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/clients', { method: 'POST', body: form });
      setShowAdd(false);
      setForm({ name: '', companyName: '', phone: '', email: '', city: '', gstNumber: '', address: '' });
      loadClients();
    } catch (err) {
      setError(err.message);
    }
  }

  async function openClientDetail(id) {
    try {
      const res = await apiRequest(`/clients/${id}`);
      setDetail(res);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Clients</h1>
          <p className="page-subtitle">
            Unified client database with billing totals and complete payment history.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowAdd(true)}>
          <Plus size={16} /> Add Client
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div className="search-input-wrap" style={{ maxWidth: 380 }}>
          <Search size={15} className="search-icon" />
          <input
            className="form-input"
            style={{ paddingLeft: '2.1rem' }}
            placeholder="Search client, company, phone, city..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="card">
        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading clients...</p>
        ) : clients.length === 0 ? (
          <p className="empty-hint">No clients yet. Clients are automatically created when deals are closed.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Client / Company</th>
                  <th>Phone</th>
                  <th>City</th>
                  <th>Account Manager</th>
                  <th>Total Billed</th>
                  <th>Total Paid</th>
                  <th>Outstanding</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c._id} style={{ cursor: 'pointer' }} onClick={() => openClientDetail(c._id)}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{c.name}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>{c.companyName || c.email || '—'}</div>
                    </td>
                    <td>{c.phone}</td>
                    <td>{c.city || '—'}</td>
                    <td>{c.accountManager?.name || '—'}</td>
                    <td>{formatCurrency(c.totalBilled)}</td>
                    <td>{formatCurrency(c.totalPaid)}</td>
                    <td>
                      <span className={c.outstanding > 0 ? 'badge badge-warning' : 'badge badge-success'}>
                        {formatCurrency(c.outstanding)}
                      </span>
                    </td>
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
              <h2>Add Client</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAdd(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Client Name *</label>
                  <input className="form-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Company Name</label>
                  <input className="form-input" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone *</label>
                  <input className="form-input" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input type="email" className="form-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">City</label>
                  <input className="form-input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">GST Number</label>
                  <input className="form-input" value={form.gstNumber} onChange={(e) => setForm({ ...form, gstNumber: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Billing Address</label>
                <textarea className="form-textarea" rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create Client</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal-card" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>{detail.client.name}</h2>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-subtle)' }}>
                  {detail.client.phone} • {detail.client.companyName || 'Individual'}
                </span>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDetail(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="kpi-grid" style={{ marginBottom: '1rem' }}>
              <div className="card kpi-card">
                <div className="kpi-label">Total Billed</div>
                <div className="kpi-value" style={{ fontSize: '1.2rem' }}>{formatCurrency(detail.client.totalBilled)}</div>
              </div>
              <div className="card kpi-card">
                <div className="kpi-label">Total Paid</div>
                <div className="kpi-value" style={{ fontSize: '1.2rem' }}>{formatCurrency(detail.client.totalPaid)}</div>
              </div>
              <div className="card kpi-card">
                <div className="kpi-label">Outstanding</div>
                <div className="kpi-value" style={{ fontSize: '1.2rem' }}>{formatCurrency(detail.client.outstanding)}</div>
              </div>
            </div>

            <h3 style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>Payment History ({detail.payments.length})</h3>
            {detail.payments.length === 0 ? (
              <p className="empty-hint">No payments recorded yet.</p>
            ) : (
              <div className="table-wrap" style={{ marginBottom: '1rem' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Amount</th>
                      <th>Method</th>
                      <th>Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.payments.map((p) => (
                      <tr key={p._id}>
                        <td>{new Date(p.paidAt).toLocaleDateString()}</td>
                        <td style={{ fontWeight: 600 }}>{formatCurrency(p.amount)}</td>
                        <td>{p.method}</td>
                        <td>{p.referenceId || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <h3 style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>Invoices &amp; Quotations ({detail.invoices.length})</h3>
            {detail.invoices.length === 0 ? (
              <p className="empty-hint">No invoices or quotations issued.</p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Number</th>
                      <th>Type</th>
                      <th>Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.invoices.map((inv) => (
                      <tr key={inv._id}>
                        <td style={{ fontWeight: 600 }}>{inv.invoiceNumber}</td>
                        <td>{inv.type}</td>
                        <td>{formatCurrency(inv.totalAmount)}</td>
                        <td><span className="badge">{inv.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
