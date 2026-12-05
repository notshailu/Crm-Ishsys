import { useCallback, useEffect, useState } from 'react';
import { Check, Clock, Plus, Printer, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, isSuperAdmin } from '../constants/crm';

export default function HRPayrollPage() {
  const { user } = useAuth();
  const isHrAdmin = isSuperAdmin(user);

  const [tab, setTab] = useState('attendance');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [payroll, setPayroll] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveForm, setLeaveForm] = useState({ leaveType: 'Casual', startDate: '', endDate: '', reason: '' });

  const [showPayModal, setShowPayModal] = useState(false);
  const [payForm, setPayForm] = useState({
    employeeId: '',
    month: new Date().toISOString().slice(0, 7),
    baseSalary: '',
    incentives: 0,
    salaryAdvance: 0,
    deductions: 0,
    notes: '',
  });

  const [slip, setSlip] = useState(null);

  const loadHR = useCallback(async () => {
    setError('');
    try {
      const [attRes, lvRes, prRes] = await Promise.all([
        apiRequest(`/hr/attendance?month=${month}`),
        apiRequest('/hr/leaves'),
        apiRequest(`/hr/payroll?month=${month}`),
      ]);
      setAttendance(attRes.records || []);
      setLeaves(lvRes.leaves || []);
      setPayroll(prRes.records || []);

      if (isHrAdmin) {
        const empRes = await apiRequest('/users/executives');
        setEmployees(empRes.users || []);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [month, isHrAdmin]);

  useEffect(() => {
    loadHR();
  }, [loadHR]);

  async function handleClock(action) {
    setError('');
    setNotice('');
    try {
      await apiRequest('/hr/attendance', { method: 'POST', body: { action, status: 'Present' } });
      setNotice(action === 'checkin' ? 'Checked in for today.' : 'Checked out for today.');
      loadHR();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleApplyLeave(e) {
    e.preventDefault();
    try {
      await apiRequest('/hr/leaves', { method: 'POST', body: leaveForm });
      setShowLeaveModal(false);
      setLeaveForm({ leaveType: 'Casual', startDate: '', endDate: '', reason: '' });
      loadHR();
    } catch (err) {
      setError(err.message);
    }
  }

  async function reviewLeave(id, status) {
    try {
      await apiRequest(`/hr/leaves/${id}`, { method: 'PATCH', body: { status } });
      loadHR();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSavePayroll(e) {
    e.preventDefault();
    try {
      await apiRequest('/hr/payroll', {
        method: 'POST',
        body: {
          ...payForm,
          baseSalary: payForm.baseSalary === '' ? undefined : Number(payForm.baseSalary),
          incentives: Number(payForm.incentives) || 0,
          salaryAdvance: Number(payForm.salaryAdvance) || 0,
          deductions: Number(payForm.deductions) || 0,
        },
      });
      setShowPayModal(false);
      loadHR();
    } catch (err) {
      setError(err.message);
    }
  }

  async function markPaid(id) {
    try {
      await apiRequest(`/hr/payroll/${id}/pay`, { method: 'POST', body: { paymentMethod: 'Bank Transfer' } });
      loadHR();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">HR &amp; Payroll</h1>
          <p className="page-subtitle">
            Attendance tracking, leave approvals, salary/stipend slips, and payroll payouts.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input type="month" className="form-input" style={{ width: 'auto' }} value={month} onChange={(e) => setMonth(e.target.value)} />
          <button type="button" className="btn btn-secondary" onClick={() => handleClock('checkin')}>
            <Clock size={15} /> Check In
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => handleClock('checkout')}>
            Check Out
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setShowLeaveModal(true)}>
            <Plus size={15} /> Apply Leave
          </button>
          {isHrAdmin && (
            <button type="button" className="btn btn-primary" onClick={() => setShowPayModal(true)}>
              <Plus size={15} /> Process Payroll
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
        <button type="button" className={`btn ${tab === 'attendance' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('attendance')}>
          Attendance ({attendance.length})
        </button>
        <button type="button" className={`btn ${tab === 'leaves' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('leaves')}>
          Leave Requests ({leaves.length})
        </button>
        <button type="button" className={`btn ${tab === 'payroll' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('payroll')}>
          Payroll &amp; Salary Slips ({payroll.length})
        </button>
      </div>

      {tab === 'attendance' && (
        <div className="card">
          {attendance.length === 0 ? (
            <p className="empty-hint">No attendance records for {month}.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Employee</th>
                    <th>Status</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.map((a) => (
                    <tr key={a._id}>
                      <td style={{ fontWeight: 600 }}>{a.date}</td>
                      <td>{a.employee?.name || '—'}</td>
                      <td><span className="badge badge-success">{a.status}</span></td>
                      <td>{a.checkIn ? new Date(a.checkIn).toLocaleTimeString() : '—'}</td>
                      <td>{a.checkOut ? new Date(a.checkOut).toLocaleTimeString() : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'leaves' && (
        <div className="card">
          {leaves.length === 0 ? (
            <p className="empty-hint">No leave requests.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Type</th>
                    <th>Dates</th>
                    <th>Reason</th>
                    <th>Status</th>
                    {isHrAdmin && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {leaves.map((l) => (
                    <tr key={l._id}>
                      <td style={{ fontWeight: 600 }}>{l.employee?.name || '—'}</td>
                      <td>{l.leaveType}</td>
                      <td>
                        {new Date(l.startDate).toLocaleDateString()} → {new Date(l.endDate).toLocaleDateString()}
                      </td>
                      <td>{l.reason}</td>
                      <td>
                        <span className={l.status === 'Approved' ? 'badge badge-success' : l.status === 'Rejected' ? 'badge badge-danger' : 'badge'}>
                          {l.status}
                        </span>
                      </td>
                      {isHrAdmin && (
                        <td>
                          {l.status === 'Pending' && (
                            <div style={{ display: 'flex', gap: '0.4rem' }}>
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => reviewLeave(l._id, 'Approved')}>
                                <Check size={14} /> Approve
                              </button>
                              <button type="button" className="btn btn-ghost btn-sm" onClick={() => reviewLeave(l._id, 'Rejected')}>
                                Reject
                              </button>
                            </div>
                          )}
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

      {tab === 'payroll' && (
        <div className="card">
          {payroll.length === 0 ? (
            <p className="empty-hint">No payroll records for {month}.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Employee</th>
                    <th>Base</th>
                    <th>Incentives</th>
                    <th>Advance</th>
                    <th>Deductions</th>
                    <th>Net Payable</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {payroll.map((p) => (
                    <tr key={p._id}>
                      <td>{p.month}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.employee?.name || '—'}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>{p.employee?.designation || p.employee?.role}</div>
                      </td>
                      <td>{formatCurrency(p.baseSalary)}</td>
                      <td>{formatCurrency(p.incentives)}</td>
                      <td>{formatCurrency(p.salaryAdvance)}</td>
                      <td>{formatCurrency(p.deductions)}</td>
                      <td style={{ fontWeight: 700 }}>{formatCurrency(p.netPayable)}</td>
                      <td>
                        <span className={p.paymentStatus === 'Paid' ? 'badge badge-success' : 'badge badge-warning'}>
                          {p.paymentStatus}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSlip(p)}>
                            <Printer size={14} /> Slip
                          </button>
                          {isHrAdmin && p.paymentStatus !== 'Paid' && (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => markPaid(p._id)}>
                              Mark Paid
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
      )}

      {showLeaveModal && (
        <div className="modal-backdrop" onClick={() => setShowLeaveModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Apply for Leave</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowLeaveModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleApplyLeave}>
              <div className="form-group">
                <label className="form-label">Leave Type</label>
                <select className="form-select" value={leaveForm.leaveType} onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}>
                  <option value="Casual">Casual</option>
                  <option value="Sick">Sick</option>
                  <option value="Earned">Earned</option>
                  <option value="Unpaid">Unpaid</option>
                </select>
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Start Date *</label>
                  <input type="date" className="form-input" required value={leaveForm.startDate} onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">End Date *</label>
                  <input type="date" className="form-input" required value={leaveForm.endDate} onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Reason *</label>
                <textarea className="form-textarea" rows={2} required value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowLeaveModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Submit Request</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPayModal && (
        <div className="modal-backdrop" onClick={() => setShowPayModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Process Monthly Payroll</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPayModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleSavePayroll}>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Employee *</label>
                  <select
                    className="form-select"
                    required
                    value={payForm.employeeId}
                    onChange={(e) => {
                      const emp = employees.find((u) => u.id === e.target.value);
                      setPayForm({ ...payForm, employeeId: e.target.value, baseSalary: emp ? String(emp.baseSalary || 0) : '' });
                    }}
                  >
                    <option value="">Select employee...</option>
                    {employees.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Month *</label>
                  <input type="month" className="form-input" required value={payForm.month} onChange={(e) => setPayForm({ ...payForm, month: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Base Salary / Stipend (INR)</label>
                  <input type="number" className="form-input" value={payForm.baseSalary} onChange={(e) => setPayForm({ ...payForm, baseSalary: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Incentives (INR)</label>
                  <input type="number" className="form-input" value={payForm.incentives} onChange={(e) => setPayForm({ ...payForm, incentives: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Salary Advance (INR)</label>
                  <input type="number" className="form-input" value={payForm.salaryAdvance} onChange={(e) => setPayForm({ ...payForm, salaryAdvance: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Deductions (INR)</label>
                  <input type="number" className="form-input" value={payForm.deductions} onChange={(e) => setPayForm({ ...payForm, deductions: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowPayModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Payroll</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {slip && (
        <div className="modal-backdrop" onClick={() => setSlip(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>Ishsys Technologies — Salary Slip</h2>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-subtle)' }}>Pay Period: {slip.month}</span>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSlip(null)}><X size={18} /></button>
            </div>
            <div style={{ marginBottom: '1rem', fontSize: '0.88rem' }}>
              <div><strong>Employee:</strong> {slip.employee?.name}</div>
              <div><strong>Email:</strong> {slip.employee?.email}</div>
              <div><strong>Department:</strong> {slip.employee?.department || '—'}</div>
            </div>
            <table className="table" style={{ marginBottom: '1rem' }}>
              <tbody>
                <tr><td>Base Salary / Stipend</td><td style={{ textAlign: 'right' }}>{formatCurrency(slip.baseSalary)}</td></tr>
                <tr><td>Incentives</td><td style={{ textAlign: 'right' }}>+ {formatCurrency(slip.incentives)}</td></tr>
                <tr><td>Salary Advance</td><td style={{ textAlign: 'right' }}>- {formatCurrency(slip.salaryAdvance)}</td></tr>
                <tr><td>Deductions</td><td style={{ textAlign: 'right' }}>- {formatCurrency(slip.deductions)}</td></tr>
                <tr><td><strong>Net Payable</strong></td><td style={{ textAlign: 'right' }}><strong>{formatCurrency(slip.netPayable)}</strong></td></tr>
              </tbody>
            </table>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className={slip.paymentStatus === 'Paid' ? 'badge badge-success' : 'badge badge-warning'}>
                Status: {slip.paymentStatus}
              </span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
                <Printer size={14} /> Print Slip
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
