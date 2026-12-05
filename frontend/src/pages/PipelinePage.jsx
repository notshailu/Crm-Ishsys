import { useCallback, useEffect, useState } from 'react';
import { Phone, Search, SlidersHorizontal, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useDebounce } from '../hooks/useDebounce';
import {
  formatCurrency,
  isSuperAdmin,
  LEAD_SOURCES,
  LEAD_STATUSES,
} from '../constants/crm';

const PIPELINE_VIEWS = [
  { id: 'all', label: 'All Stages', stages: LEAD_STATUSES },
  {
    id: 'calling',
    label: 'Fresh & Calling',
    stages: ['New Lead', 'Contacted', 'Connected'],
  },
  {
    id: 'qualified',
    label: 'Qualified & Demos',
    stages: ['Interested', 'Demo Scheduled', 'Demo Completed'],
  },
  {
    id: 'closing',
    label: 'Closing & Won',
    stages: ['Negotiation', 'Payment Pending', 'Won'],
  },
  { id: 'lost', label: 'Lost', stages: ['Lost'] },
];

export default function PipelinePage() {
  const { user } = useAuth();
  const isAdmin = isSuperAdmin(user);

  const [leads, setLeads] = useState([]);
  const [executives, setExecutives] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Views & Filters
  const [viewMode, setViewMode] = useState('all');
  const [hideEmpty, setHideEmpty] = useState(false);
  const [search, setSearch] = useState('');
  const [execFilter, setExecFilter] = useState('');
  const [campaignFilter, setCampaignFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const debouncedSearch = useDebounce(search, 350);
  const debouncedCity = useDebounce(cityFilter, 350);

  // Drag & Drop
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);

  // Quick Detail Modal
  const [activeLead, setActiveLead] = useState(null);
  const [noteText, setNoteText] = useState('');

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '500' });
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      if (isAdmin && execFilter) params.set('assignedTo', execFilter);
      if (campaignFilter) params.set('campaignName', campaignFilter);
      if (sourceFilter !== 'all') params.set('leadSource', sourceFilter);
      if (debouncedCity.trim()) params.set('city', debouncedCity.trim());
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const res = await apiRequest(`/leads?${params.toString()}`);
      setLeads(res.leads || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, execFilter, campaignFilter, sourceFilter, debouncedCity, dateFrom, dateTo, isAdmin]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  useEffect(() => {
    apiRequest('/users/executives')
      .then((res) => setExecutives(res.users || []))
      .catch(() => {});
    if (isAdmin) {
      apiRequest('/meta/campaigns')
        .then((res) => setCampaigns((res.campaigns || []).map((c) => c.name)))
        .catch(() => {});
    }
  }, [isAdmin]);

  async function moveLead(leadId, targetStatus) {
    const existing = leads.find((l) => l._id === leadId);
    if (!existing || existing.status === targetStatus) return;

    const prevLeads = leads;
    setLeads((curr) =>
      curr.map((l) => (l._id === leadId ? { ...l, status: targetStatus } : l))
    );

    try {
      await apiRequest(`/leads/${leadId}`, {
        method: 'PATCH',
        body: { status: targetStatus },
      });
    } catch (err) {
      setLeads(prevLeads);
      setError(err.message);
    }
  }

  async function openLeadDetail(leadId) {
    try {
      const res = await apiRequest(`/leads/${leadId}`);
      setActiveLead(res.lead);
    } catch (err) {
      setError(err.message);
    }
  }

  async function updateActiveLead(updates) {
    if (!activeLead) return;
    try {
      const res = await apiRequest(`/leads/${activeLead._id}`, {
        method: 'PATCH',
        body: updates,
      });
      setActiveLead(res.lead);
      loadLeads();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!activeLead || !noteText.trim()) return;
    try {
      const res = await apiRequest(`/leads/${activeLead._id}/notes`, {
        method: 'POST',
        body: { text: noteText.trim() },
      });
      setActiveLead(res.lead);
      setNoteText('');
    } catch (err) {
      setError(err.message);
    }
  }

  const activeView = PIPELINE_VIEWS.find((v) => v.id === viewMode) || PIPELINE_VIEWS[0];
  const visibleStages = activeView.stages.filter((stage) => {
    if (!hideEmpty) return true;
    return leads.some((l) => l.status === stage);
  });

  const visibleLeads = leads.filter((l) => activeView.stages.includes(l.status));
  const totalPipelineValue = visibleLeads.reduce((s, l) => s + (l.dealValue || 0), 0);
  const wonValue = visibleLeads
    .filter((l) => l.status === 'Won')
    .reduce((s, l) => s + (l.dealValue || 0), 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Sales Pipeline</h1>
          <p className="page-subtitle">
            {visibleLeads.length} leads in view • Pipeline Value: {formatCurrency(totalPipelineValue)} • Won: {formatCurrency(wonValue)}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="topbar-tabs" style={{ display: 'flex', flexWrap: 'wrap' }}>
            {PIPELINE_VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                className={`topbar-tab ${viewMode === v.id ? 'active' : ''}`}
                onClick={() => setViewMode(v.id)}
              >
                {v.label}
              </button>
            ))}
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={hideEmpty}
              onChange={(e) => setHideEmpty(e.target.checked)}
            />
            Hide empty
          </label>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div
          className="filter-bar"
          style={{ gridTemplateColumns: isAdmin ? '1.6fr 1fr 1fr auto' : '2fr 1fr auto' }}
        >
          <div className="search-input-wrap">
            <Search size={15} className="search-icon" />
            <input
              className="form-input"
              style={{ paddingLeft: '2.1rem' }}
              placeholder="Search name, phone, city, campaign..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {isAdmin && (
            <select
              className="form-select"
              value={execFilter}
              onChange={(e) => setExecFilter(e.target.value)}
            >
              <option value="">All Interns / Executives</option>
              <option value="unassigned">Unassigned</option>
              {executives
                .filter((ex) => ['intern', 'executive', 'super_admin'].includes(ex.role))
                .map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.role === 'intern' ? 'Intern' : ex.role === 'executive' ? 'Exec' : 'Admin'})
                  </option>
                ))}
            </select>
          )}

          {isAdmin ? (
            <select
              className="form-select"
              value={campaignFilter}
              onChange={(e) => setCampaignFilter(e.target.value)}
            >
              <option value="">All Campaigns</option>
              {campaigns.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          ) : (
            <select
              className="form-select"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
            >
              <option value="all">All Sources</option>
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          )}

          <button
            type="button"
            className={`btn ${showMoreFilters ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setShowMoreFilters((v) => !v)}
          >
            <SlidersHorizontal size={15} /> More Filters
          </button>
        </div>

        {showMoreFilters && (
          <div className="filter-bar" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', marginTop: '0.65rem' }}>
            <select
              className="form-select"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
            >
              <option value="all">All Sources</option>
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              className="form-input"
              placeholder="Filter by city..."
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
            />
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <input
                type="date"
                className="form-input"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Date from"
              />
              <input
                type="date"
                className="form-input"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Date to"
              />
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Loading pipeline...</p>
      ) : (
        <div className="kanban-board">
          {visibleStages.map((stage) => {
            const stageLeads = leads.filter((l) => l.status === stage);
            const stageValue = stageLeads.reduce((s, l) => s + (l.dealValue || 0), 0);

            return (
              <div
                key={stage}
                className={`kanban-col ${dragOverStage === stage ? 'drag-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStage(stage);
                }}
                onDragLeave={() => setDragOverStage(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverStage(null);
                  if (draggedId) {
                    moveLead(draggedId, stage);
                    setDraggedId(null);
                  }
                }}
              >
                <div className="kanban-col-header">
                  <div>
                    <div className="kanban-col-title">
                      {stage === 'New Lead' ? 'Fresh (New Lead)' : stage === 'Contacted' ? 'Not Connected' : stage}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                      {formatCurrency(stageValue)}
                    </div>
                  </div>
                  <span className="badge">{stageLeads.length}</span>
                </div>

                <div className="kanban-col-body">
                  {stageLeads.map((lead) => (
                    <div
                      key={lead._id}
                      className="kanban-card"
                      draggable
                      onDragStart={() => setDraggedId(lead._id)}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDragOverStage(null);
                      }}
                      onClick={() => openLeadDetail(lead._id)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{lead.name}</div>
                        {lead.city && (
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-subtle)' }}>{lead.city}</span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 4 }} onClick={(e) => e.stopPropagation()}>
                        <Phone size={12} style={{ color: 'var(--accent)' }} />
                        <a href={`tel:${lead.phone}`} style={{ fontSize: '0.78rem', color: 'var(--accent)', fontWeight: 500 }}>
                          {lead.phone}
                        </a>
                      </div>

                      {lead.campaignName && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', marginTop: 4 }}>
                          {lead.campaignName}
                        </div>
                      )}

                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 3 }}>
                        Owner: {lead.assignedTo?.name || 'Unassigned'}
                      </div>

                      <div
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 6 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                          {formatCurrency(lead.dealValue)}
                        </span>
                        <select
                          className="form-select"
                          style={{ padding: '0.2rem 0.4rem', fontSize: '0.72rem', width: 'auto' }}
                          value={lead.status}
                          onChange={(e) => moveLead(lead._id, e.target.value)}
                          aria-label={`Change stage for ${lead.name}`}
                        >
                          {LEAD_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s === 'New Lead' ? 'Fresh' : s === 'Contacted' ? 'Not Connected' : s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeLead && (
        <div className="modal-backdrop" onClick={() => setActiveLead(null)}>
          <div className="modal-card" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 style={{ marginBottom: 4 }}>{activeLead.name}</h2>
                <span style={{ fontSize: '0.84rem', color: 'var(--text-subtle)' }}>
                  {activeLead.phone} • {activeLead.email || 'No email'} • {activeLead.city || 'No city'}
                </span>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActiveLead(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="form-grid-2" style={{ marginBottom: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Stage</label>
                <select
                  className="form-select"
                  value={activeLead.status}
                  onChange={(e) => updateActiveLead({ status: e.target.value })}
                >
                  {LEAD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              {isAdmin && (
                <div className="form-group">
                  <label className="form-label">Assigned To</label>
                  <select
                    className="form-select"
                    value={activeLead.assignedTo?._id || ''}
                    onChange={(e) => updateActiveLead({ assignedTo: e.target.value || null })}
                  >
                    <option value="">Unassigned</option>
                    {executives.map((ex) => (
                      <option key={ex.id} value={ex.id}>{ex.name} ({ex.role})</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Deal Value (INR)</label>
                <input
                  type="number"
                  className="form-input"
                  defaultValue={activeLead.dealValue || 0}
                  onBlur={(e) => updateActiveLead({ dealValue: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Next Follow-up</label>
                <input
                  type="datetime-local"
                  className="form-input"
                  defaultValue={activeLead.nextFollowUp ? new Date(activeLead.nextFollowUp).toISOString().slice(0, 16) : ''}
                  onBlur={(e) => updateActiveLead({ nextFollowUp: e.target.value || null })}
                />
              </div>
            </div>

            <h3 style={{ fontSize: '0.92rem', marginBottom: '0.5rem' }}>Internal Notes</h3>
            <form onSubmit={handleAddNote} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <input
                className="form-input"
                placeholder="Add call note..."
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm">Add</button>
            </form>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: 160, overflowY: 'auto' }}>
              {(activeLead.notes || []).length === 0 ? (
                <p className="empty-hint">No notes yet.</p>
              ) : (
                [...activeLead.notes].reverse().map((n) => (
                  <div key={n._id} style={{ padding: '0.45rem 0.7rem', background: 'var(--surface-muted)', borderRadius: 6, fontSize: '0.84rem' }}>
                    <div>{n.text}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                      {n.author?.name || 'System'} • {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
