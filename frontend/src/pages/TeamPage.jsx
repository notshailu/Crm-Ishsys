import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { formatCurrency, ROLE_LABELS } from '../constants/crm';

const EMPTY_USER = {
  name: '',
  email: '',
  phone: '',
  password: '',
  role: 'executive',
  employeeType: 'full_time',
  designation: '',
  department: 'Sales',
  baseSalary: '',
  commissionRate: 5,
};

export default function TeamPage() {
  const [team, setTeam] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_USER);
  const [saving, setSaving] = useState(false);

  async function loadTeam() {
    setLoading(true);
    try {
      const res = await apiRequest('/users/team');
      setTeam(res.team || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTeam();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: {
          ...form,
          baseSalary: Number(form.baseSalary) || 0,
          commissionRate: Number(form.commissionRate) || 0,
        },
      });
      setShowModal(false);
      setForm(EMPTY_USER);
      loadTeam();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(member) {
    try {
      await apiRequest(`/users/${member.id}`, {
        method: 'PATCH',
        body: { isActive: !member.isActive },
      });
      loadTeam();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(member) {
    if (!window.confirm(`Delete ${member.name} (${member.email})? Their assigned leads will become Unassigned.`)) {
      return;
    }
    setError('');
    try {
      await apiRequest(`/users/${member.id}`, { method: 'DELETE' });
      loadTeam();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Team &amp; Role Management</h1>
          <p className="page-subtitle">
            Manage Sales Executives, Interns, Finance Managers, and Developers.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={16} /> Add Team Member
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading team...</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Department / Designation</th>
                  <th>Base Salary / Stipend</th>
                  <th>Leads</th>
                  <th>Deals</th>
                  <th>Revenue</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {team.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{m.name}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>{m.email}</div>
                    </td>
                    <td><span className="badge">{ROLE_LABELS[m.role] || m.role}</span></td>
                    <td>
                      <div>{m.department || '—'}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)' }}>{m.designation || ''}</div>
                    </td>
                    <td>{formatCurrency(m.baseSalary)}</td>
                    <td>{m.stats.totalLeads}</td>
                    <td>{m.stats.dealsClosed}</td>
                    <td>{formatCurrency(m.stats.revenueGenerated)}</td>
                    <td>
                      <span className={m.isActive ? 'badge badge-success' : 'badge badge-danger'}>
                        {m.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {m.role !== 'super_admin' && (
                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => toggleActive(m)}
                          >
                            {m.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--danger)' }}
                            onClick={() => handleDelete(m)}
                            title="Delete team member"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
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
              <h2>Add Team Member</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Full Name *</label>
                  <input className="form-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Email *</label>
                  <input type="email" className="form-input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone</label>
                  <input className="form-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Password *</label>
                  <input type="password" className="form-input" minLength={6} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Role *</label>
                  <select className="form-select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                    <option value="executive">Sales Executive</option>
                    <option value="intern">Intern</option>
                    <option value="finance_manager">Finance Manager</option>
                    <option value="developer">Developer</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Employment Type</label>
                  <select className="form-select" value={form.employeeType} onChange={(e) => setForm({ ...form, employeeType: e.target.value })}>
                    <option value="full_time">Full-Time</option>
                    <option value="intern">Intern</option>
                    <option value="contract">Contract</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Department</label>
                  <input className="form-input" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Designation</label>
                  <input className="form-input" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Monthly Salary / Stipend (INR)</label>
                  <input type="number" className="form-input" value={form.baseSalary} onChange={(e) => setForm({ ...form, baseSalary: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Commission Rate (%)</label>
                  <input type="number" className="form-input" value={form.commissionRate} onChange={(e) => setForm({ ...form, commissionRate: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
