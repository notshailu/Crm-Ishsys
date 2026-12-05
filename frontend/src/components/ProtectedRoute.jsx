import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="auth-page">
        <p style={{ color: '#52525b' }}>Loading Ishsys CRM...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (roles) {
    const effectiveRole = user.role === 'admin' ? 'super_admin' : user.role;
    const allowed = roles.includes(effectiveRole) || (roles.includes('admin') && effectiveRole === 'super_admin');
    if (!allowed) {
      return <Navigate to="/" replace />;
    }
  }

  return children;
}
