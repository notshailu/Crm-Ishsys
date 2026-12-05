import { useCallback, useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, isSuperAdmin } from '../constants/crm';

const DELIVERY_STATUSES = ['Not Started', 'In Progress', 'Testing', 'Delivered', 'On Hold'];
const TASK_STATUSES = ['Todo', 'In Progress', 'Review', 'Done'];

export default function ProjectsPage() {
  const { user } = useAuth();
  const superAdmin = isSuperAdmin(user);
  const canCreate = superAdmin || user?.role === 'executive';

  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [team, setTeam] = useState([]);
  const [error, setError] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: '',
    clientId: '',
    projectValue: '',
    deadline: '',
    assignedDevelopers: [],
  });

  const [detail, setDetail] = useState(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [updateText, setUpdateText] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [projRes, execRes] = await Promise.all([
        apiRequest('/projects'),
        apiRequest('/users/executives'),
      ]);
      setProjects(projRes.projects || []);
      setTeam(execRes.users || []);
      if (canCreate) {
        const cliRes = await apiRequest('/clients?limit=200').catch(() => ({ clients: [] }));
        setClients(cliRes.clients || []);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [canCreate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateProject(e) {
    e.preventDefault();
    try {
      await apiRequest('/projects', {
        method: 'POST',
        body: {
          ...form,
          projectValue: Number(form.projectValue) || 0,
          deadline: form.deadline || null,
        },
      });
      setShowAdd(false);
      setForm({ name: '', clientId: '', projectValue: '', deadline: '', assignedDevelopers: [] });
      loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function openProject(id) {
    try {
      const res = await apiRequest(`/projects/${id}`);
      setDetail(res);
    } catch (err) {
      setError(err.message);
    }
  }

  async function updateProjectField(payload) {
    if (!detail) return;
    try {
      const res = await apiRequest(`/projects/${detail.project._id}`, {
        method: 'PATCH',
        body: payload,
      });
      setDetail((prev) => ({ ...prev, project: res.project }));
      loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddTask(e) {
    e.preventDefault();
    if (!detail || !taskTitle.trim()) return;
    try {
      await apiRequest(`/projects/${detail.project._id}/tasks`, {
        method: 'POST',
        body: { title: taskTitle.trim(), assignedTo: taskAssignee || null },
      });
      setTaskTitle('');
      setTaskAssignee('');
      openProject(detail.project._id);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleTaskStatus(taskId, status) {
    if (!detail) return;
    try {
      await apiRequest(`/projects/${detail.project._id}/tasks/${taskId}`, {
        method: 'PATCH',
        body: { status },
      });
      openProject(detail.project._id);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handlePostUpdate(e) {
    e.preventDefault();
    if (!updateText.trim()) return;
    await updateProjectField({ updateText: updateText.trim() });
    setUpdateText('');
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects &amp; Tasks</h1>
          <p className="page-subtitle">
            Client delivery tracking, milestones, developer assignments, and task boards.
          </p>
        </div>
        {canCreate && (
          <button type="button" className="btn btn-primary" onClick={() => setShowAdd(true)}>
            <Plus size={16} /> New Project
          </button>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {projects.length === 0 ? (
          <p className="empty-hint">No projects assigned or created yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Client</th>
                  <th>Developers</th>
                  <th>Deadline</th>
                  <th>Progress</th>
                  <th>Delivery Status</th>
                  {superAdmin && <th>Value / Payment</th>}
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => (
                  <tr key={p._id} style={{ cursor: 'pointer' }} onClick={() => openProject(p._id)}>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td>{p.client?.name || 'Internal'}</td>
                    <td>{(p.assignedDevelopers || []).map((d) => d.name).join(', ') || 'Unassigned'}</td>
                    <td>{p.deadline ? new Date(p.deadline).toLocaleDateString() : '—'}</td>
                    <td>{p.progressPct}%</td>
                    <td><span className="badge">{p.deliveryStatus}</span></td>
                    {superAdmin && (
                      <td>
                        {formatCurrency(p.projectValue)} ({p.paymentStatus})
                      </td>
                    )}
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
              <h2>Create Project</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAdd(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleCreateProject}>
              <div className="form-group">
                <label className="form-label">Project Name *</label>
                <input className="form-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Client</label>
                  <select className="form-select" value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
                    <option value="">Internal / Unlinked</option>
                    {clients.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Deadline</label>
                  <input type="date" className="form-input" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
                </div>
                {superAdmin && (
                  <div className="form-group">
                    <label className="form-label">Project Value (INR)</label>
                    <input type="number" className="form-input" value={form.projectValue} onChange={(e) => setForm({ ...form, projectValue: e.target.value })} />
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label">Assign Developer / Intern</label>
                  <select
                    className="form-select"
                    value={form.assignedDevelopers[0] || ''}
                    onChange={(e) => setForm({ ...form, assignedDevelopers: e.target.value ? [e.target.value] : [] })}
                  >
                    <option value="">Select developer...</option>
                    {team.filter((t) => ['developer', 'intern', 'super_admin'].includes(t.role)).map((t) => (
                      <option key={t.id} value={t.id}>{t.name} ({t.role})</option>
                    ))}
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create Project</button>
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
                <h2>{detail.project.name}</h2>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-subtle)' }}>
                  Client: {detail.project.client?.name || 'Internal'}
                </span>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDetail(null)}><X size={18} /></button>
            </div>

            <div className="form-grid-2" style={{ marginBottom: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Delivery Status</label>
                <select
                  className="form-select"
                  value={detail.project.deliveryStatus}
                  onChange={(e) => updateProjectField({ deliveryStatus: e.target.value })}
                >
                  {DELIVERY_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Progress ({detail.project.progressPct}%)</label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={detail.project.progressPct}
                  onChange={(e) => updateProjectField({ progressPct: Number(e.target.value) })}
                />
              </div>
            </div>

            <h3 style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>Tasks ({detail.tasks.length})</h3>
            <form onSubmit={handleAddTask} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
              <input className="form-input" style={{ flex: 2 }} placeholder="New task title..." value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
              <select className="form-select" style={{ flex: 1 }} value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)}>
                <option value="">Assign to...</option>
                {team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <button type="submit" className="btn btn-primary btn-sm">Add Task</button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '1rem' }}>
              {detail.tasks.map((t) => (
                <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.75rem', background: 'var(--surface-muted)', borderRadius: 6 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{t.title}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>{t.assignedTo?.name || 'Unassigned'}</div>
                  </div>
                  <select
                    className="form-select"
                    style={{ width: 'auto', padding: '0.2rem 0.45rem', fontSize: '0.78rem' }}
                    value={t.status}
                    onChange={(e) => handleTaskStatus(t._id, e.target.value)}
                  >
                    {TASK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              ))}
            </div>

            <h3 style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>Progress Updates</h3>
            <form onSubmit={handlePostUpdate} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.6rem' }}>
              <input className="form-input" placeholder="Post progress update..." value={updateText} onChange={(e) => setUpdateText(e.target.value)} />
              <button type="submit" className="btn btn-secondary btn-sm">Post</button>
            </form>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: 140, overflowY: 'auto' }}>
              {[...(detail.project.updates || [])].reverse().map((u) => (
                <div key={u._id} style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {u.text} <span style={{ color: 'var(--text-subtle)' }}>— {u.author?.name || 'Team'} ({new Date(u.createdAt).toLocaleDateString()})</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
