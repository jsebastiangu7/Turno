import { Navigate, Route, Routes } from 'react-router';
import { GuestOnly, RequireAuth } from '../guards/RequireAuth';
import { AppLayout, type NavItem } from '../layouts/AppLayout';
import { LandingPage } from '../pages/public/LandingPage';
import { LoginPage } from '../pages/public/LoginPage';
import { NotFoundPage } from '../pages/public/NotFoundPage';
import { HomePlaceholder } from '../pages/HomePlaceholder';

const PERSONA_NAV: NavItem[] = [{ to: '/persona', label: 'Inicio', icon: 'home', end: true }];
const EMPRESA_NAV: NavItem[] = [{ to: '/empresa', label: 'Inicio', icon: 'home', end: true }];
const ADMIN_NAV: NavItem[] = [{ to: '/admin', label: 'Resumen', icon: 'home', end: true }];

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
      </Route>

      <Route element={<RequireAuth roles={['PERSONA']} />}>
        <Route path="/persona" element={<AppLayout nav={PERSONA_NAV} />}>
          <Route index element={<HomePlaceholder title="Turnos cerca de ti" />} />
        </Route>
      </Route>

      <Route element={<RequireAuth roles={['EMPRESA']} />}>
        <Route path="/empresa" element={<AppLayout nav={EMPRESA_NAV} />}>
          <Route index element={<HomePlaceholder title="Panel de empresa" />} />
        </Route>
      </Route>

      <Route element={<RequireAuth roles={['ADMINISTRADOR']} />}>
        <Route path="/admin" element={<AppLayout nav={ADMIN_NAV} />}>
          <Route index element={<HomePlaceholder title="Administración" />} />
        </Route>
      </Route>

      <Route path="/inicio" element={<Navigate to="/" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
