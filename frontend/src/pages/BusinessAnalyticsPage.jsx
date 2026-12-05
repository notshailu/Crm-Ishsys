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

export default function BusinessAnalyticsPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest(`/analytics/business?month=${month}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  }, [month]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const k = data?.kpis || {
    monthlyRevenue: 0,
    monthlyExpenses: 0,
    operatingProfit: 0,
    leadConversionRate: 0,
    campaignROI: 0,
    costPerQualifiedLead: 0,
    customerAcquisitionCost: 0,
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Business Analytics</h1>
          <p className="page-subtitle">
            Executive P&amp;L, CAC, ROI, product-wise revenue, and 6-month business comparison.
          </p>
        </div>
        <input
          type="month"
          className="form-input"
          style={{ width: 'auto' }}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="kpi-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="card kpi-card">
          <div className="kpi-label">Monthly Revenue</div>
          <div className="kpi-value">{formatCurrency(k.monthlyRevenue)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Monthly Expenses</div>
          <div className="kpi-value">{formatCurrency(k.monthlyExpenses)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Operating Profit</div>
          <div className="kpi-value" style={{ color: k.operatingProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}>
            {formatCurrency(k.operatingProfit)}
          </div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Lead Conversion</div>
          <div className="kpi-value">{k.leadConversionRate}%</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Campaign ROI</div>
          <div className="kpi-value">{k.campaignROI}%</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Cost / Qualified Lead</div>
          <div className="kpi-value">{formatCurrency(k.costPerQualifiedLead)}</div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-label">Customer Acquisition Cost</div>
          <div className="kpi-value">{formatCurrency(k.customerAcquisitionCost)}</div>
        </div>
      </div>

      <div className="charts-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="card">
          <h3 className="chart-title">Monthly Comparison (Revenue vs Expenses vs Profit)</h3>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <BarChart data={data?.monthlyComparison || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#52525b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52525b' }} />
                <Tooltip />
                <Bar dataKey="revenue" name="Revenue" fill="#09090b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#a1a1aa" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Profit" fill="#52525b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h3 className="chart-title">Product / Package-Wise Revenue</h3>
          {(data?.productRevenue || []).length === 0 ? (
            <p className="empty-hint">No product sales recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Software Package</th>
                    <th>Deals</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {data.productRevenue.map((p) => (
                    <tr key={p.packageName}>
                      <td style={{ fontWeight: 600 }}>{p.packageName}</td>
                      <td>{p.deals}</td>
                      <td style={{ fontWeight: 600 }}>{formatCurrency(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h3 className="chart-title">Employee Sales Performance</h3>
        {(data?.employeePerformance || []).length === 0 ? (
          <p className="empty-hint">No closed deals recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Role</th>
                  <th>Deals Closed</th>
                  <th>Revenue Generated</th>
                </tr>
              </thead>
              <tbody>
                {data.employeePerformance.map((e) => (
                  <tr key={e.name}>
                    <td style={{ fontWeight: 600 }}>{e.name}</td>
                    <td style={{ textTransform: 'capitalize' }}>{e.role}</td>
                    <td>{e.deals}</td>
                    <td style={{ fontWeight: 600 }}>{formatCurrency(e.revenue)}</td>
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
