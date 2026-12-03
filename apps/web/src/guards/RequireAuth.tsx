import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../contexts/AuthContext';
import { Loading } from '../components/ui';
import type { Role } from '../types/auth';
import { homeFor } from '../utils/roles';

/**
 * Protege rutas en el cliente para la experiencia de usuario.
 * La autorización real se aplica SIEMPRE en NestJS (guards JWT + RBAC).
 */
export function RequireAuth({ roles }: { roles?: Role[] }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return <Outlet />;
}

export function GuestOnly() {
  const { user, loading, redirectTo } = useAuth();
  if (loading) return <Loading />;
  if (user) return <Navigate to={redirectTo ?? homeFor(user.role)} replace />;
  return <Outlet />;
}
