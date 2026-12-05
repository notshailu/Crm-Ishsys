import { useEffect, useState } from 'react';
import { RefreshCw, Link2, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, isSuperAdmin } from '../constants/crm';

export default function MetaAdsPage() {
  const { user } = useAuth();
  const isAdmin = isSuperAdmin(user);

  const [status, setStatus] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showConnect, setShowConnect] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [assets, setAssets] = useState(null);
  const [selectedBiz, setSelectedBiz] = useState('');
  const [selectedPage, setSelectedPage] = useState('');
  const [selectedAdAcc, setSelectedAdAcc] = useState('');

  async function loadMeta() {
    setLoading(true);
    try {
      const [st, cmp] = await Promise.all([
        apiRequest('/meta/status'),
        apiRequest('/meta/campaigns'),
      ]);
      setStatus(st);
      setCampaigns(cmp.campaigns || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMeta();
  }, []);

  async function handleDiscover() {
    if (!tokenInput.trim()) return;
    setError('');
    try {
      const res = await apiRequest('/meta/connect', {
        method: 'POST',
        body: { metaAccessToken: tokenInput.trim(), discoverOnly: true },
      });
      setAssets(res.assets);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveConnection(e) {
    e.preventDefault();
    setError('');
    try {
      const biz = assets?.businesses?.find((b) => b.id === selectedBiz);
      const page = assets?.pages?.find((p) => p.id === selectedPage);
      const acc = assets?.adAccounts?.find((a) => a.id === selectedAdAcc);

      await apiRequest('/meta/connect', {
        method: 'POST',
        body: {
          metaAccessToken: tokenInput.trim() || undefined,
          metaBusinessId: selectedBiz,
          metaBusinessName: biz?.name || '',
          facebookPageId: selectedPage,
          facebookPageName: page?.name || '',
          adAccountId: selectedAdAcc,
          adAccountName: acc?.name || '',
        },
      });
      setShowConnect(false);
      setNotice('Meta Business, Page & Ad Account connected.');
      loadMeta();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSync() {
    setSyncing(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest('/meta/sync', { method: 'POST' });
      setNotice(`Synced ${res.count} campaigns from Meta Marketing API.`);
      loadMeta();
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncing(false);
    }
  }

  async function handleSyncLeads() {
    setSyncing(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest('/meta/sync-leads', { method: 'POST' });
      setNotice(`Synced Meta Leads: ${res.imported} imported, ${res.skippedDuplicates} skipped (${res.formsCount} forms).`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Meta Ads Manager</h1>
          <p className="page-subtitle">
            Connect Facebook Business, Page, and Ad Account to sync campaigns and Instant Form leads.
          </p>
        </div>
        {isAdmin && (
          <div style={{ display: 'flex', gap: '0.6rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowConnect(true)}>
              <Link2 size={16} /> {status?.connected ? 'Update Connection' : 'Connect Meta'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleSyncLeads} disabled={syncing}>
              <RefreshCw size={16} /> Sync Leads
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSync} disabled={syncing}>
              <RefreshCw size={16} /> {syncing ? 'Syncing...' : 'Sync Campaigns'}
            </button>
          </div>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="kpi-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="card kpi-card">
          <div className="kpi-label">Meta Connection</div>
          <div className="kpi-value" style={{ fontSize: '1.15rem' }}>
            {status?.connected ? 'Connected' : 'Not Connected'}
          </div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Business Account</div>
          <div className="kpi-value" style={{ fontSize: '1rem' }}>
            {status?.metaBusinessName || status?.metaBusinessId || '—'}
          </div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Facebook Page</div>
          <div className="kpi-value" style={{ fontSize: '1rem' }}>
            {status?.facebookPageName || status?.facebookPageId || '—'}
          </div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Ad Account</div>
          <div className="kpi-value" style={{ fontSize: '1rem' }}>
            {status?.adAccountName || status?.adAccountId || '—'}
          </div>
        </div>
      </div>

      <div className="card">
        <h3 className="chart-title">Synced Campaigns ({campaigns.length})</h3>
        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading campaigns...</p>
        ) : campaigns.length === 0 ? (
          <p className="empty-hint">
            No campaigns synced yet. Connect your Meta Ad Account and click &ldquo;Sync Campaigns&rdquo;.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Status</th>
                  <th>Ad Sets / Ads</th>
                  <th>Spend</th>
                  <th>Impressions</th>
                  <th>Reach</th>
                  <th>Clicks</th>
                  <th>Meta Leads</th>
                  <th>CPL</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{c.name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>{c.objective}</div>
                    </td>
                    <td><span className="badge">{c.status}</span></td>
                    <td>{c.adSets?.length || 0} / {c.ads?.length || 0}</td>
                    <td>{formatCurrency(c.insights?.spend)}</td>
                    <td>{(c.insights?.impressions || 0).toLocaleString()}</td>
                    <td>{(c.insights?.reach || 0).toLocaleString()}</td>
                    <td>{(c.insights?.clicks || 0).toLocaleString()}</td>
                    <td>{c.insights?.leads || 0}</td>
                    <td>{formatCurrency(c.insights?.cpl)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showConnect && (
        <div className="modal-backdrop" onClick={() => setShowConnect(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Connect Meta Business &amp; Ads</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowConnect(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveConnection}>
              <div className="form-group">
                <label className="form-label">Meta System User / Long-Lived Access Token</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="password"
                    className="form-input"
                    placeholder="EAA..."
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                  />
                  <button type="button" className="btn btn-secondary" onClick={handleDiscover}>
                    Fetch Assets
                  </button>
                </div>
              </div>

              {assets ? (
                <>
                  <div className="form-group">
                    <label className="form-label">Business Account</label>
                    <select className="form-select" value={selectedBiz} onChange={(e) => setSelectedBiz(e.target.value)}>
                      <option value="">Select Business...</option>
                      {assets.businesses.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.id})</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Facebook Page</label>
                    <select className="form-select" value={selectedPage} onChange={(e) => setSelectedPage(e.target.value)}>
                      <option value="">Select Page...</option>
                      {assets.pages.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Ad Account</label>
                    <select className="form-select" value={selectedAdAcc} onChange={(e) => setSelectedAdAcc(e.target.value)}>
                      <option value="">Select Ad Account...</option>
                      {assets.adAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.id})</option>)}
                    </select>
                  </div>
                </>
              ) : (
                <div className="form-grid-2">
                  <div className="form-group">
                    <label className="form-label">Business ID</label>
                    <input className="form-input" value={selectedBiz} onChange={(e) => setSelectedBiz(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Facebook Page ID</label>
                    <input className="form-input" value={selectedPage} onChange={(e) => setSelectedPage(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Ad Account ID (act_...)</label>
                    <input className="form-input" value={selectedAdAcc} onChange={(e) => setSelectedAdAcc(e.target.value)} />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowConnect(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Connection</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
