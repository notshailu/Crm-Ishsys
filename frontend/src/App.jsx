import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import LeadsPage from './pages/LeadsPage';
import PipelinePage from './pages/PipelinePage';
import SalesPage from './pages/SalesPage';
import TeamPage from './pages/TeamPage';
import FollowUpsMeetingsPage from './pages/FollowUpsMeetingsPage';
import WhatsAppInboxPage from './pages/WhatsAppInboxPage';
import MetaAdsPage from './pages/MetaAdsPage';
import CampaignAnalyticsPage from './pages/CampaignAnalyticsPage';
import SettingsPage from './pages/SettingsPage';
import ClientsPage from './pages/ClientsPage';
import FinancePage from './pages/FinancePage';
import HRPayrollPage from './pages/HRPayrollPage';
import BudgetPage from './pages/BudgetPage';
import ProjectsPage from './pages/ProjectsPage';
import BusinessAnalyticsPage from './pages/BusinessAnalyticsPage';
import OwnerLedgerPage from './pages/OwnerLedgerPage';
import ProfitCalculatorPage from './pages/ProfitCalculatorPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="leads" element={<LeadsPage />} />
            <Route path="pipeline" element={<PipelinePage />} />
            <Route path="whatsapp" element={<WhatsAppInboxPage />} />
            <Route
              path="meta-ads"
              element={
                <ProtectedRoute roles={['super_admin']}>
                  <MetaAdsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="analytics"
              element={
                <ProtectedRoute roles={['super_admin']}>
                  <CampaignAnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route path="follow-ups" element={<FollowUpsMeetingsPage />} />
            <Route
              path="clients"
              element={
                <ProtectedRoute roles={['super_admin']}>
                  <ClientsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="owner-ledger"
              element={
                <ProtectedRoute roles={['super_admin']}>
                  <OwnerLedgerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="profit-calculator"
              element={
                <ProtectedRoute roles={['super_admin']}>
                  <ProfitCalculatorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="sales"
              element={
                <ProtectedRoute roles={['super_admin']}>
                  <SalesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="finance"
              element={
                <ProtectedRoute roles={['super_admin']}>
                  <FinancePage />
                </ProtectedRoute>
              }
            />
            <Route path="hr" element={<HRPayrollPage />} />
            <Route
              path="budgets"
              element={
                <ProtectedRoute roles={['super_admin']}>
                  <BudgetPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="projects"
              element={
                <ProtectedRoute roles={['super_admin', 'developer', 'intern', 'executive']}>
                  <ProjectsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="business-analytics"
              element={
                <ProtectedRoute roles={['super_admin']}>
                  <BusinessAnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="team"
              element={
                <ProtectedRoute roles={['admin']}>
                  <TeamPage />
                </ProtectedRoute>
              }
            />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
