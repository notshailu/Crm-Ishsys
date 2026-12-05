import { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { isSuperAdmin } from '../constants/crm';

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const isAdmin = isSuperAdmin(user);

  const [tab, setTab] = useState('profile');
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [waForm, setWaForm] = useState({
    whatsappBusinessAccountId: '',
    whatsappPhoneNumberId: '',
    whatsappAccessToken: '',
    webhookVerifyToken: '',
  });
  const [capiForm, setCapiForm] = useState({
    pixelId: '',
    capiAccessToken: '',
    capiEnabled: false,
  });
  const [auditLogs, setAuditLogs] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAdmin) return;
    apiRequest('/settings')
      .then((res) => {
        setWaForm((prev) => ({
          ...prev,
          whatsappBusinessAccountId: res.whatsapp?.whatsappBusinessAccountId || '',
          whatsappPhoneNumberId: res.whatsapp?.whatsappPhoneNumberId || '',
          webhookVerifyToken: res.whatsapp?.webhookVerifyToken || '',
        }));
        setCapiForm((prev) => ({
          ...prev,
          pixelId: res.capi?.pixelId || '',
          capiEnabled: Boolean(res.capi?.capiEnabled),
        }));
      })
      .catch(() => {});

    apiRequest('/settings/audit-logs')
      .then((res) => setAuditLogs(res.logs || []))
      .catch(() => {});
  }, [isAdmin]);

  async function saveProfile(e) {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const res = await apiRequest('/auth/profile', {
        method: 'PATCH',
        body: { name, phone },
      });
      setUser(res.user);
      setMessage('Profile updated.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function savePassword(e) {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      await apiRequest('/auth/password', {
        method: 'PATCH',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Password updated.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveWhatsApp(e) {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      await apiRequest('/settings/whatsapp', { method: 'PUT', body: waForm });
      setWaForm((p) => ({ ...p, whatsappAccessToken: '' }));
      setMessage('WhatsApp Cloud API settings saved securely.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveCapi(e) {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      await apiRequest('/settings/capi', { method: 'PUT', body: capiForm });
      setCapiForm((p) => ({ ...p, capiAccessToken: '' }));
      setMessage('Meta Conversions API settings saved securely.');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Account preferences, security, and server-side integration credentials.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <button type="button" className={`btn ${tab === 'profile' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('profile')}>
          Profile &amp; Password
        </button>
        {isAdmin && (
          <>
            <button type="button" className={`btn ${tab === 'whatsapp' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('whatsapp')}>
              WhatsApp Cloud API
            </button>
            <button type="button" className={`btn ${tab === 'capi' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('capi')}>
              Meta Conversions API
            </button>
            <button type="button" className={`btn ${tab === 'audit' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('audit')}>
              Audit Logs
            </button>
          </>
        )}
      </div>

      {tab === 'profile' && (
        <div className="charts-grid">
          <div className="card">
            <h3 className="chart-title">Profile</h3>
            <form onSubmit={saveProfile}>
              <div className="form-group">
                <label className="form-label">Name</label>
                <input className="form-input" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input className="form-input" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-primary">Save Profile</button>
            </form>
          </div>

          <div className="card">
            <h3 className="chart-title">Change Password</h3>
            <form onSubmit={savePassword}>
              <div className="form-group">
                <label className="form-label">Current Password</label>
                <input type="password" className="form-input" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">New Password</label>
                <input type="password" className="form-input" minLength={6} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-primary">Update Password</button>
            </form>
          </div>
        </div>
      )}

      {tab === 'whatsapp' && isAdmin && (
        <div className="card" style={{ maxWidth: 640 }}>
          <h3 className="chart-title">WhatsApp Cloud API Configuration</h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-subtle)', marginBottom: '1rem' }}>
            Webhook Callback URL: <code>https://your-domain.com/api/webhooks/meta</code>
          </p>
          <form onSubmit={saveWhatsApp}>
            <div className="form-group">
              <label className="form-label">WhatsApp Business Account ID (WABA)</label>
              <input className="form-input" value={waForm.whatsappBusinessAccountId} onChange={(e) => setWaForm({ ...waForm, whatsappBusinessAccountId: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Phone Number ID</label>
              <input className="form-input" value={waForm.whatsappPhoneNumberId} onChange={(e) => setWaForm({ ...waForm, whatsappPhoneNumberId: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Permanent Access Token (leave blank to keep existing)</label>
              <input type="password" className="form-input" placeholder="EAA..." value={waForm.whatsappAccessToken} onChange={(e) => setWaForm({ ...waForm, whatsappAccessToken: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Webhook Verify Token</label>
              <input className="form-input" value={waForm.webhookVerifyToken} onChange={(e) => setWaForm({ ...waForm, webhookVerifyToken: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-primary">Save WhatsApp Settings</button>
          </form>
        </div>
      )}

      {tab === 'capi' && isAdmin && (
        <div className="card" style={{ maxWidth: 640 }}>
          <h3 className="chart-title">Meta Conversions API (Server-Side Events)</h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-subtle)', marginBottom: '1rem' }}>
            Automatically sends deduplicated <strong>QualifiedLead</strong>, <strong>DemoCompleted</strong>, and verified <strong>Purchase</strong> events for consenting leads.
          </p>
          <form onSubmit={saveCapi}>
            <div className="form-group">
              <label className="form-label">Meta Pixel / Dataset ID</label>
              <input className="form-input" value={capiForm.pixelId} onChange={(e) => setCapiForm({ ...capiForm, pixelId: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Conversions API Access Token (leave blank to keep existing)</label>
              <input type="password" className="form-input" placeholder="EAA..." value={capiForm.capiAccessToken} onChange={(e) => setCapiForm({ ...capiForm, capiAccessToken: e.target.value })} />
            </div>
            <div className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.5rem' }}>
              <input
                id="capiEnabled"
                type="checkbox"
                checked={capiForm.capiEnabled}
                onChange={(e) => setCapiForm({ ...capiForm, capiEnabled: e.target.checked })}
              />
              <label htmlFor="capiEnabled" className="form-label" style={{ margin: 0 }}>
                Enable Server-Side Conversion Events
              </label>
            </div>
            <button type="submit" className="btn btn-primary">Save CAPI Settings</button>
          </form>
        </div>
      )}

      {tab === 'audit' && isAdmin && (
        <div className="card">
          <h3 className="chart-title">Recent Security &amp; Activity Audit Logs</h3>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log._id}>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-subtle)' }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td>{log.actor?.name || 'System'}</td>
                    <td><span className="badge">{log.action}</span></td>
                    <td>{log.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
