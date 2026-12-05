import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '../services/api';
import { formatCurrency, isSuperAdmin } from '../constants/crm';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage() {
  const { user } = useAuth();
  const superAdmin = isSuperAdmin(user);
  const isIntern = user?.role === 'intern';
  const isDeveloper = user?.role === 'developer';

  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/dashboard/stats?range=${range}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleSyncCampaigns() {
    setSyncing(true);
    try {
      await apiRequest('/meta/sync', { method: 'POST' });
      loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncing(false);
    }
  }

  if (loading && !data) {
    return <p style={{ color: 'var(--text-muted)' }}>Loading dashboard metrics...</p>;
  }

  if (error && !data) {
    return <div className="alert alert-error">{error}</div>;
  }

  const {
    kpis,
    pipelineSummary = [],
    metaCampaigns = [],
    todaysFollowUps = [],
    whatsappQueue = [],
    charts,
  } = data;

  // Dedicated Non-Admin Workspace Dashboard (Intern / Sales Executive / Developer — no financial or Meta Spend data)
  if (!superAdmin) {
    const showCalling = user?.role !== 'developer';
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">
              {showCalling ? 'My Calling Dashboard' : 'My Workspace Dashboard'}
            </h1>
            <p className="page-subtitle">
              {showCalling
                ? 'Your assigned leads, daily follow-ups, and calling progress.'
                : 'Your assigned projects, tasks, and attendance.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <Link to="/hr" className="btn btn-secondary">
              Attendance &amp; Leaves
            </Link>
            {showCalling ? (
              <Link to="/leads?category=fresh" className="btn btn-primary">
                Start Calling Fresh Leads ({kpis.freshCount || 0})
              </Link>
            ) : (
              <Link to="/projects" className="btn btn-primary">
                Open My Projects
              </Link>
            )}
          </div>
        </div>

        {showCalling && (
          <>
            <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <div className="card kpi-card">
                <div className="kpi-label">My Assigned Leads</div>
                <div className="kpi-value">{kpis.totalLeads}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)', marginTop: 4 }}>
                  +{kpis.newLeadsToday} assigned today
                </div>
              </div>
              <div className="card kpi-card">
                <div className="kpi-label">Fresh (To Call)</div>
                <div className="kpi-value">{kpis.freshCount || 0}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)', marginTop: 4 }}>
                  Ready for first call
                </div>
              </div>
              <div className="card kpi-card">
                <div className="kpi-label">Connected / Qualified</div>
                <div className="kpi-value">
                  {(kpis.connectedCount || 0) + (kpis.interestedLeads || 0)}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)', marginTop: 4 }}>
                  {kpis.notConnectedCount || 0} not connected
                </div>
              </div>
              <div className="card kpi-card">
                <div className="kpi-label">Pending Follow-ups</div>
                <div className="kpi-value">{kpis.dueFollowUpsCount}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)', marginTop: 4 }}>
                  Due today or overdue
                </div>
              </div>
            </div>

            <div className="card" style={{ marginTop: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                <h3 className="chart-title" style={{ margin: 0 }}>My Lead Buckets</h3>
                <Link to="/leads" style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent)' }}>
                  View All Leads →
                </Link>
              </div>
              <div className="pipeline-strip" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
                {[
                  { label: 'FRESH', count: kpis.freshCount || 0, to: '/leads?category=fresh' },
                  { label: 'CONNECTED', count: kpis.connectedCount || 0, to: '/leads?category=connected' },
                  { label: 'NOT CONNECTED', count: kpis.notConnectedCount || 0, to: '/leads?category=not_connected' },
                  { label: 'QUALIFIED', count: kpis.qualifiedCount || 0, to: '/leads?category=qualified' },
                  { label: 'PAYMENT', count: kpis.paymentCount || 0, to: '/leads?category=payment', highlight: true },
                ].map((b) => (
                  <Link key={b.label} to={b.to} className={`pipeline-stage-box ${b.highlight ? 'highlight' : ''}`}>
                    <div className="pipeline-stage-label">{b.label}</div>
                    <div className="pipeline-stage-count">{b.count}</div>
                  </Link>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="exec-grid" style={{ marginTop: '1.25rem' }}>
          <div className="card">
            <h3 className="chart-title">My Daily Lead Activity (14 Days)</h3>
            <div style={{ width: '100%', height: 230 }}>
              <ResponsiveContainer>
                <LineChart data={charts.dailyLeadGeneration}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="leads" stroke="#1d4ed8" strokeWidth={2} dot={{ r: 3, fill: '#1d4ed8' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 className="chart-title" style={{ margin: 0 }}>Today&apos;s Follow-ups</h3>
              <Link to="/follow-ups" className="badge badge-warning">
                {kpis.dueFollowUpsCount} due
              </Link>
            </div>
            {todaysFollowUps.length === 0 ? (
              <p className="empty-hint">No pending follow-ups due today.</p>
            ) : (
              <div className="rail-list">
                {todaysFollowUps.map((f) => (
                  <div key={f._id} className="rail-item">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: '0.84rem' }}>
                      <span>{f.leadName}</span>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>
                        {new Date(f.dueAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>{f.note}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Super Admin / Executive / Finance Dashboard
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Executive Dashboard</h1>
          <p className="page-subtitle">
            Real-time overview across sales pipeline, Meta Ads acquisition, and WhatsApp operations.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="topbar-tabs" style={{ display: 'flex' }}>
            {[
              { id: '7d', label: '7D' },
              { id: '30d', label: '30D' },
              { id: '90d', label: 'Quarter' },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                className={`topbar-tab ${range === r.id ? 'active' : ''}`}
                onClick={() => setRange(r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
          <Link to="/leads" className="btn btn-primary">
            <Plus size={16} /> Add Lead
          </Link>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div className="card kpi-card">
          <div className="kpi-label">Total Revenue (Won)</div>
          <div className="kpi-value">{formatCurrency(kpis.totalRevenue)}</div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)', marginTop: 4 }}>
            {kpis.dealsWon} closed deals • {kpis.conversionRate}% conv.
          </div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Active Pipeline</div>
          <div className="kpi-value">{formatCurrency(kpis.activePipelineValue)}</div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)', marginTop: 4 }}>
            {kpis.qualifiedCount} qualified opportunities
          </div>
        </div>
        {superAdmin && (
          <div className="card kpi-card">
            <div className="kpi-label">Meta Leads</div>
            <div className="kpi-value">{kpis.metaLeads}</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)', marginTop: 4 }}>
              From {formatCurrency(kpis.metaSpend)} ad spend • {formatCurrency(kpis.metaCpl)} CPL
            </div>
          </div>
        )}
        <div className="card kpi-card">
          <div className="kpi-label">Total Leads / Today</div>
          <div className="kpi-value">
            {kpis.totalLeads} <span style={{ fontSize: '0.95rem', fontWeight: 500, color: 'var(--text-subtle)' }}>(+{kpis.newLeadsToday} today)</span>
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)', marginTop: 4 }}>
            {kpis.whatsappWaitingCount} unread WhatsApp threads
          </div>
        </div>
      </div>

      <div className="exec-grid" style={{ marginTop: '1.25rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem', minWidth: 0 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <div>
                <h3 className="chart-title" style={{ margin: 0 }}>Sales Pipeline Stages</h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
                  Lead-to-close conversion across active software deals
                </span>
              </div>
              <Link to="/pipeline" style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent)' }}>
                View Pipeline →
              </Link>
            </div>
            <div className="pipeline-strip">
              {pipelineSummary.map((st) => (
                <div key={st.label} className={`pipeline-stage-box ${st.highlight ? 'highlight' : ''}`}>
                  <div className="pipeline-stage-label">{st.label}</div>
                  <div className="pipeline-stage-count">{st.count}</div>
                  <div className="pipeline-stage-sub">{st.sub}</div>
                </div>
              ))}
            </div>
          </div>

          {superAdmin && (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 className="chart-title" style={{ margin: 0 }}>
                  Meta Ads Campaigns ({metaCampaigns.length})
                </h3>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleSyncCampaigns} disabled={syncing}>
                  <RefreshCw size={14} /> {syncing ? 'Syncing...' : 'Sync Campaigns'}
                </button>
              </div>
              {metaCampaigns.length === 0 ? (
                <p className="empty-hint">No Meta campaigns synced yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Campaign</th>
                        <th>Status</th>
                        <th>Spend</th>
                        <th>Clicks</th>
                        <th>Leads</th>
                        <th>CPL</th>
                      </tr>
                    </thead>
                    <tbody>
                      {metaCampaigns.map((c) => (
                        <tr key={c._id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{c.name}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                              {c.objective} • {c.adsCount} Ads
                            </div>
                          </td>
                          <td><span className="badge">{c.status}</span></td>
                          <td>{formatCurrency(c.spend)}</td>
                          <td>{c.clicks.toLocaleString()}</td>
                          <td style={{ fontWeight: 600, color: 'var(--accent)' }}>{c.leads}</td>
                          <td>{formatCurrency(c.cpl)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 className="chart-title" style={{ margin: 0 }}>Today&apos;s Follow-ups</h3>
              <Link to="/follow-ups" className="badge badge-warning">
                {kpis.dueFollowUpsCount} due
              </Link>
            </div>
            {todaysFollowUps.length === 0 ? (
              <p className="empty-hint">No pending follow-ups due today.</p>
            ) : (
              <div className="rail-list">
                {todaysFollowUps.map((f) => (
                  <div key={f._id} className="rail-item">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: '0.84rem' }}>
                      <span>{f.leadName}</span>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>
                        {new Date(f.dueAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>{f.note}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 className="chart-title" style={{ margin: 0 }}>WhatsApp Queue</h3>
              <Link to="/whatsapp" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent)' }}>
                Open Inbox
              </Link>
            </div>
            {whatsappQueue.length === 0 ? (
              <p className="empty-hint">No WhatsApp conversations yet.</p>
            ) : (
              <div className="rail-list">
                {whatsappQueue.map((w) => (
                  <div key={w._id} className="rail-item">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: '0.84rem' }}>
                      <span>{w.customerName}</span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                        {new Date(w.lastMessageAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      {w.lastMessagePreview}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="charts-grid" style={{ marginTop: '1.25rem' }}>
        <div className="card">
          <h3 className="chart-title">Daily Lead Generation (14 Days)</h3>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <LineChart data={charts.dailyLeadGeneration}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Line type="monotone" dataKey="leads" stroke="#1d4ed8" strokeWidth={2} dot={{ r: 3, fill: '#1d4ed8' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h3 className="chart-title">Monthly Sales Revenue</h3>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={charts.monthlySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
