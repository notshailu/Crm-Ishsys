import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../services/api';
import { formatCurrency } from '../constants/crm';
import { useDebounce } from '../hooks/useDebounce';

export default function CampaignAnalyticsPage() {
  const [rows, setRows] = useState([]);
  const [totals, setTotals] = useState({
    spend: 0,
    metaLeads: 0,
    crmLeads: 0,
    sales: 0,
    revenue: 0,
    cpa: 0,
    roas: 0,
  });
  const [campaignName, setCampaignName] = useState('');
  const debouncedCampaignName = useDebounce(campaignName, 350);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (debouncedCampaignName.trim()) params.set('campaignName', debouncedCampaignName.trim());
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      const res = await apiRequest(`/analytics/campaigns?${params.toString()}`);
      setRows(res.rows || []);
      setTotals(res.totals || {});
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedCampaignName, dateFrom, dateTo]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const chartData = rows.map((r) => ({
    name: r.campaignName.length > 18 ? `${r.campaignName.slice(0, 18)}…` : r.campaignName,
    Spend: r.meta.spend,
    Revenue: r.crm.revenue,
  }));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Campaign Analytics</h1>
          <p className="page-subtitle">
            Compare Meta-reported ad metrics against verified CRM pipeline &amp; revenue outcomes.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div className="filter-bar" style={{ gridTemplateColumns: '2fr 1fr 1fr' }}>
          <input
            className="form-input"
            placeholder="Filter by campaign name..."
            value={campaignName}
            onChange={(e) => setCampaignName(e.target.value)}
          />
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

      <div className="kpi-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="card kpi-card">
          <div className="kpi-label">Meta Ad Spend</div>
          <div className="kpi-value">{formatCurrency(totals.spend)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">CRM Verified Sales</div>
          <div className="kpi-value">{totals.sales}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">CRM Revenue</div>
          <div className="kpi-value">{formatCurrency(totals.revenue)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Avg CPA</div>
          <div className="kpi-value">{formatCurrency(totals.cpa)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">ROAS</div>
          <div className="kpi-value">{totals.roas}x</div>
        </div>
      </div>

      {chartData.length > 0 && (
        <div className="card" style={{ marginBottom: '1.25rem' }}>
          <h3 className="chart-title">Ad Spend vs CRM Verified Revenue</h3>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#52525b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52525b' }} />
                <Tooltip />
                <Bar dataKey="Spend" fill="#71717a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Revenue" fill="#09090b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="card">
        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading analytics...</p>
        ) : rows.length === 0 ? (
          <p className="empty-hint">No campaign data found for the selected filters.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Meta Spend</th>
                  <th>Impr. / Reach</th>
                  <th>Clicks</th>
                  <th>Meta Leads (CPL)</th>
                  <th>CRM Leads</th>
                  <th>Qualified</th>
                  <th>Demos</th>
                  <th>Sales</th>
                  <th>CRM Revenue</th>
                  <th>CPA</th>
                  <th>ROAS</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.campaignName}>
                    <td style={{ fontWeight: 600 }}>{r.campaignName}</td>
                    <td>{formatCurrency(r.meta.spend)}</td>
                    <td>
                      {r.meta.impressions.toLocaleString()} / {r.meta.reach.toLocaleString()}
                    </td>
                    <td>{r.meta.clicks.toLocaleString()}</td>
                    <td>
                      {r.meta.leads} ({formatCurrency(r.meta.cpl)})
                    </td>
                    <td>{r.crm.leads}</td>
                    <td>{r.crm.qualifiedLeads}</td>
                    <td>{r.crm.demos}</td>
                    <td>{r.crm.sales}</td>
                    <td style={{ fontWeight: 600 }}>{formatCurrency(r.crm.revenue)}</td>
                    <td>{formatCurrency(r.crm.cpa)}</td>
                    <td>{r.crm.roas}x</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
