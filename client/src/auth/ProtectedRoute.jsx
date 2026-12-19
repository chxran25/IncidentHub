import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from './AuthContext.jsx';
import { PageLoader } from '../components/ui.jsx';

// Wraps every page that needs a login. While "who am I?" is loading we show a
// spinner (not a redirect), so refreshing the page doesn't bounce you to /login.
export function ProtectedRoute() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
