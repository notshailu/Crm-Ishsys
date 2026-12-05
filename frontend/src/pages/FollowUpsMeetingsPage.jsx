import { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Plus, Video, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { isSuperAdmin } from '../constants/crm';

const MEETING_STATUSES = ['Scheduled', 'Completed', 'Cancelled', 'No Show'];

export default function FollowUpsMeetingsPage() {
  const { user } = useAuth();
  const isAdmin = isSuperAdmin(user);

  const [tab, setTab] = useState('followups');
  const [bucket, setBucket] = useState('today');
  const [followUps, setFollowUps] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [leads, setLeads] = useState([]);
  const [executives, setExecutives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [fuForm, setFuForm] = useState({ leadId: '', dueAt: '', note: '', executiveId: '' });

  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [mtForm, setMtForm] = useState({
    leadId: '',
    title: 'Product Demo',
    scheduledAt: '',
    meetingLink: '',
    notes: '',
    executiveId: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [fuRes, mtRes, leadsRes, execRes] = await Promise.all([
        apiRequest(`/follow-ups?bucket=${bucket}`),
        apiRequest('/meetings'),
        apiRequest('/leads?limit=200'),
        apiRequest('/users/executives'),
      ]);
      setFollowUps(fuRes.followUps || []);
      setMeetings(mtRes.meetings || []);
      setLeads(leadsRes.leads || []);
      setExecutives(execRes.users || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [bucket]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateFollowUp(e) {
    e.preventDefault();
    try {
      await apiRequest('/follow-ups', { method: 'POST', body: fuForm });
      setShowFollowUpModal(false);
      setFuForm({ leadId: '', dueAt: '', note: '', executiveId: '' });
      loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function markFollowUp(id, status) {
    try {
      await apiRequest(`/follow-ups/${id}`, { method: 'PATCH', body: { status } });
      loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateMeeting(e) {
    e.preventDefault();
    try {
      await apiRequest('/meetings', { method: 'POST', body: mtForm });
      setShowMeetingModal(false);
      setMtForm({
        leadId: '',
        title: 'Product Demo',
        scheduledAt: '',
        meetingLink: '',
        notes: '',
        executiveId: '',
      });
      loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function updateMeetingStatus(id, status) {
    try {
      await apiRequest(`/meetings/${id}`, { method: 'PATCH', body: { status } });
      loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Follow-ups &amp; Meetings</h1>
          <p className="page-subtitle">
            Manage daily pending follow-ups, overdue reminders, and online demos.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setShowFollowUpModal(true)}>
            <Plus size={16} /> Add Follow-up
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setShowMeetingModal(true)}>
            <Video size={16} /> Schedule Meeting
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        <button
          type="button"
          className={`btn ${tab === 'followups' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setTab('followups')}
        >
          <Calendar size={15} /> Follow-ups ({followUps.length})
        </button>
        <button
          type="button"
          className={`btn ${tab === 'meetings' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setTab('meetings')}
        >
          <Video size={15} /> Meetings ({meetings.length})
        </button>
      </div>

      {tab === 'followups' && (
        <div className="card">
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            {[
              { id: 'today', label: "Today's Pending" },
              { id: 'overdue', label: 'Overdue' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'all', label: 'All' },
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                className={`btn btn-sm ${bucket === b.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setBucket(b.id)}
              >
                {b.label}
              </button>
            ))}
          </div>

          {loading ? (
            <p style={{ color: 'var(--text-muted)' }}>Loading follow-ups...</p>
          ) : followUps.length === 0 ? (
            <p className="empty-hint">No follow-ups in this view.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Due At</th>
                    <th>Note</th>
                    <th>Executive</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {followUps.map((f) => {
                    const isOverdue = f.status === 'Pending' && new Date(f.dueAt) < new Date();
                    return (
                      <tr key={f._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{f.lead?.name || '—'}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>{f.lead?.phone}</div>
                        </td>
                        <td>
                          <span>{new Date(f.dueAt).toLocaleString()}</span>
                          {isOverdue && (
                            <span className="badge badge-danger" style={{ marginLeft: 6 }}>Overdue</span>
                          )}
                        </td>
                        <td>{f.note}</td>
                        <td>{f.executive?.name || '—'}</td>
                        <td>
                          <span className={f.status === 'Completed' ? 'badge badge-success' : 'badge'}>
                            {f.status}
                          </span>
                        </td>
                        <td>
                          {f.status === 'Pending' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => markFollowUp(f._id, 'Completed')}
                            >
                              <CheckCircle2 size={14} /> Complete
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'meetings' && (
        <div className="card">
          {loading ? (
            <p style={{ color: 'var(--text-muted)' }}>Loading meetings...</p>
          ) : meetings.length === 0 ? (
            <p className="empty-hint">No meetings scheduled yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Lead</th>
                    <th>Scheduled Time</th>
                    <th>Executive</th>
                    <th>Link</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {meetings.map((m) => (
                    <tr key={m._id}>
                      <td style={{ fontWeight: 600 }}>{m.title}</td>
                      <td>
                        <div>{m.lead?.name || '—'}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>{m.lead?.phone}</div>
                      </td>
                      <td>{new Date(m.scheduledAt).toLocaleString()}</td>
                      <td>{m.executive?.name || '—'}</td>
                      <td>
                        {m.meetingLink ? (
                          <a href={m.meetingLink} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>
                            Join Link
                          </a>
                        ) : '—'}
                      </td>
                      <td>
                        <select
                          className="form-select"
                          style={{ width: 'auto', padding: '0.25rem 0.5rem', fontSize: '0.8rem' }}
                          value={m.status}
                          onChange={(e) => updateMeetingStatus(m._id, e.target.value)}
                        >
                          {MEETING_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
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

      {showFollowUpModal && (
        <div className="modal-backdrop" onClick={() => setShowFollowUpModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Add Follow-up Reminder</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowFollowUpModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateFollowUp}>
              <div className="form-group">
                <label className="form-label">Lead *</label>
                <select className="form-select" required value={fuForm.leadId} onChange={(e) => setFuForm({ ...fuForm, leadId: e.target.value })}>
                  <option value="">Select lead...</option>
                  {leads.map((l) => <option key={l._id} value={l._id}>{l.name} ({l.phone})</option>)}
                </select>
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Due Date &amp; Time *</label>
                  <input type="datetime-local" className="form-input" required value={fuForm.dueAt} onChange={(e) => setFuForm({ ...fuForm, dueAt: e.target.value })} />
                </div>
                {isAdmin && (
                  <div className="form-group">
                    <label className="form-label">Executive</label>
                    <select className="form-select" value={fuForm.executiveId} onChange={(e) => setFuForm({ ...fuForm, executiveId: e.target.value })}>
                      <option value="">Default / Lead Owner</option>
                      {executives.map((ex) => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
                    </select>
                  </div>
                )}
              </div>
              <div className="form-group">
                <label className="form-label">Reminder Note *</label>
                <textarea className="form-textarea" rows={2} required value={fuForm.note} onChange={(e) => setFuForm({ ...fuForm, note: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowFollowUpModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Follow-up</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showMeetingModal && (
        <div className="modal-backdrop" onClick={() => setShowMeetingModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Schedule Online Meeting</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowMeetingModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateMeeting}>
              <div className="form-group">
                <label className="form-label">Lead *</label>
                <select className="form-select" required value={mtForm.leadId} onChange={(e) => setMtForm({ ...mtForm, leadId: e.target.value })}>
                  <option value="">Select lead...</option>
                  {leads.map((l) => <option key={l._id} value={l._id}>{l.name} ({l.phone})</option>)}
                </select>
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Meeting Title *</label>
                  <input className="form-input" required value={mtForm.title} onChange={(e) => setMtForm({ ...mtForm, title: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Scheduled Time *</label>
                  <input type="datetime-local" className="form-input" required value={mtForm.scheduledAt} onChange={(e) => setMtForm({ ...mtForm, scheduledAt: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Meeting Link (Meet/Zoom)</label>
                  <input type="url" className="form-input" placeholder="https://meet.google.com/..." value={mtForm.meetingLink} onChange={(e) => setMtForm({ ...mtForm, meetingLink: e.target.value })} />
                </div>
                {isAdmin && (
                  <div className="form-group">
                    <label className="form-label">Assign Executive</label>
                    <select className="form-select" value={mtForm.executiveId} onChange={(e) => setMtForm({ ...mtForm, executiveId: e.target.value })}>
                      <option value="">Default / Lead Owner</option>
                      {executives.map((ex) => <option key={ex.id} value={ex.id}>{ex.name}</option>)}
                    </select>
                  </div>
                )}
              </div>
              <div className="form-group">
                <label className="form-label">Agenda / Notes</label>
                <textarea className="form-textarea" rows={2} value={mtForm.notes} onChange={(e) => setMtForm({ ...mtForm, notes: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowMeetingModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Schedule Meeting</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
