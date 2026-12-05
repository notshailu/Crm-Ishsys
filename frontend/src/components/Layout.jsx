import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calculator,
  CalendarClock,
  DollarSign,
  FolderKanban,
  Kanban,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  PiggyBank,
  Receipt,
  Settings,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { ROLE_LABELS } from '../constants/crm';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, group: 'crm', roles: ['super_admin', 'executive', 'intern', 'finance_manager', 'developer'] },
  { to: '/leads', label: 'Leads', icon: Users, group: 'crm', roles: ['super_admin', 'executive', 'intern'] },
  { to: '/pipeline', label: 'Sales Pipeline', icon: Kanban, group: 'crm', roles: ['super_admin', 'executive', 'intern'] },
  { to: '/whatsapp', label: 'WhatsApp Inbox', icon: MessageSquare, group: 'crm', roles: ['super_admin', 'executive'] },
  { to: '/follow-ups', label: 'Follow-ups & Meetings', icon: CalendarClock, group: 'crm', roles: ['super_admin', 'executive', 'intern'], showOverdue: true },
  { to: '/clients', label: 'Clients', icon: Building2, group: 'crm', roles: ['super_admin'] },

  { to: '/meta-ads', label: 'Meta Ads', icon: Megaphone, group: 'marketing', roles: ['super_admin'] },
  { to: '/analytics', label: 'Campaign Analytics', icon: BarChart3, group: 'marketing', roles: ['super_admin'] },

  { to: '/owner-ledger', label: 'Earnings & Ledger', icon: Wallet, group: 'finance', roles: ['super_admin'] },
  { to: '/profit-calculator', label: 'Profit Calculator', icon: Calculator, group: 'finance', roles: ['super_admin'] },
  { to: '/sales', label: 'Sales & Revenue', icon: DollarSign, group: 'finance', roles: ['super_admin'] },
  { to: '/finance', label: 'Finance & Accounting', icon: Receipt, group: 'finance', roles: ['super_admin'] },
  { to: '/budgets', label: 'Budget Management', icon: PiggyBank, group: 'finance', roles: ['super_admin'] },
  { to: '/hr', label: 'HR & Payroll', icon: Briefcase, group: 'finance', roles: ['super_admin', 'finance_manager', 'executive', 'intern', 'developer'] },
  { to: '/projects', label: 'Projects & Tasks', icon: FolderKanban, group: 'finance', roles: ['super_admin', 'developer', 'intern', 'executive'] },
  { to: '/business-analytics', label: 'Business Analytics', icon: TrendingUp, group: 'finance', roles: ['super_admin'] },

  { to: '/team', label: 'Team & Roles', icon: UserCheck, group: 'system', roles: ['super_admin'] },
  { to: '/settings', label: 'Settings', icon: Settings, group: 'system', roles: ['super_admin', 'executive', 'intern', 'finance_manager', 'developer'] },
];

const WORKSPACE_TABS = [
  { id: 'all', label: 'All' },
  { id: 'crm', label: 'CRM & Sales' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'finance', label: 'Finance & Ops' },
  { id: 'system', label: 'System' },
];

const LEAD_SUBCATEGORIES = [
  { to: '/leads', label: 'All Leads', category: '' },
  { to: '/leads?category=fresh', label: 'Fresh', category: 'fresh' },
  { to: '/leads?category=connected', label: 'Connected', category: 'connected' },
  { to: '/leads?category=not_connected', label: 'Not Connected', category: 'not_connected' },
  { to: '/leads?category=followups', label: 'Follow-ups', category: 'followups' },
  { to: '/leads?category=qualified', label: 'Qualified', category: 'qualified' },
  { to: '/leads?category=payment', label: 'Payment', category: 'payment' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const currentCategory = new URLSearchParams(location.search).get('category') || '';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState('all');
  const [overdueCount, setOverdueCount] = useState(0);
  const [metaConnected, setMetaConnected] = useState(false);

  const effectiveRole = user?.role === 'admin' ? 'super_admin' : user?.role;
  const roleItems = NAV_ITEMS.filter((item) => item.roles.includes(effectiveRole));
  const visibleItems =
    activeGroup === 'all' ? roleItems : roleItems.filter((item) => item.group === activeGroup);

  useEffect(() => {
    if (['super_admin', 'executive', 'intern'].includes(effectiveRole)) {
      apiRequest('/follow-ups?bucket=overdue', { skipAuthRedirect: true })
        .then((res) => setOverdueCount((res.followUps || []).length))
        .catch(() => {});
    }
    if (['super_admin', 'executive'].includes(effectiveRole)) {
      apiRequest('/meta/status', { skipAuthRedirect: true })
        .then((res) => setMetaConnected(Boolean(res.connected)))
        .catch(() => {});
    }
  }, [effectiveRole]);

  const initials = (user?.name || 'IT')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <img
              src="/ishsys-logo.png"
              alt="Ishsys Technologies"
              style={{ height: 28, width: 'auto', objectFit: 'contain', display: 'block' }}
            />
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {visibleItems.map(({ to, label, icon: Icon, end, showOverdue }) => (
            <div key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setMobileOpen(false)}
              >
                <Icon size={17} />
                <span style={{ flex: 1 }}>{label}</span>
                {showOverdue && overdueCount > 0 && (
                  <span className="badge badge-danger" style={{ fontSize: '0.68rem', padding: '0.05rem 0.4rem' }}>
                    {overdueCount}
                  </span>
                )}
              </NavLink>
              {to === '/leads' && location.pathname === '/leads' && (
                <div className="sidebar-subnav">
                  {LEAD_SUBCATEGORIES.map((sub) => {
                    const isSubActive = currentCategory === sub.category;
                    return (
                      <Link
                        key={sub.label}
                        to={sub.to}
                        className={`sidebar-sublink ${isSubActive ? 'active' : ''}`}
                        onClick={() => setMobileOpen(false)}
                      >
                        {sub.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.65rem' }}>
          {['super_admin', 'executive'].includes(effectiveRole) && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: '0.75rem',
                color: metaConnected ? 'var(--success)' : 'var(--text-subtle)',
                padding: '0.35rem 0.5rem',
                background: 'var(--bg)',
                borderRadius: 6,
                border: '1px solid var(--border)',
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  background: metaConnected ? '#16a34a' : '#94a3b8',
                }}
              />
              <span>{metaConnected ? 'Meta Ads Synced' : 'Meta Not Connected'}</span>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.name}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                {ROLE_LABELS[user?.role] || user?.role}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={logout}
              title="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>

            <div className="topbar-tabs">
              {WORKSPACE_TABS.filter((t) => t.id === 'all' || roleItems.some((item) => item.group === t.id)).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`topbar-tab ${activeGroup === t.id ? 'active' : ''}`}
                  onClick={() => setActiveGroup(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="topbar-right">
            <NavLink to="/follow-ups" className="btn btn-ghost btn-sm" title="Follow-ups">
              <Bell size={16} />
              {overdueCount > 0 && (
                <span className="badge badge-danger" style={{ fontSize: '0.68rem', padding: '0.05rem 0.35rem' }}>
                  {overdueCount}
                </span>
              )}
            </NavLink>

            <div className="user-pill">
              <div className="user-avatar">{initials}</div>
              <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>{user?.name}</span>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-subtle)' }}>
                  {ROLE_LABELS[user?.role] || user?.role}
                </span>
              </div>
            </div>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
