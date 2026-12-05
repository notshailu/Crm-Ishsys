import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { formatCurrency, LEAD_STATUSES } from '../constants/crm';

export default function PipelinePage() {
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '200' });
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest(`/leads?${params.toString()}`);
      setLeads(res.leads || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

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

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Sales Pipeline</h1>
          <p className="page-subtitle">
            Drag and drop leads across all 10 sales stages.
          </p>
        </div>
        <input
          className="form-input"
          style={{ maxWidth: 280 }}
          placeholder="Filter pipeline leads..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Loading pipeline...</p>
      ) : (
        <div className="kanban-board">
          {LEAD_STATUSES.map((stage) => {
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
                    <div className="kanban-col-title">{stage}</div>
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
                    >
                      <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{lead.name}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        {lead.phone}
                      </div>
                      {lead.campaignName && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', marginTop: 4 }}>
                          {lead.campaignName}
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 6 }}>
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
                            <option key={s} value={s}>{s}</option>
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
    </div>
  );
}
