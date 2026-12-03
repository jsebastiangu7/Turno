import { Navigate, Route, Routes } from 'react-router';
import { GuestOnly, RequireAuth } from '../guards/RequireAuth';
import { AppLayout, type NavItem } from '../layouts/AppLayout';
import { LandingPage } from '../pages/public/LandingPage';
import { LoginPage } from '../pages/public/LoginPage';
import { NotFoundPage } from '../pages/public/NotFoundPage';
import { RegisterPersonPage } from '../pages/public/RegisterPersonPage';
import { RegisterCompanyPage } from '../pages/public/RegisterCompanyPage';
import { HomePlaceholder } from '../pages/HomePlaceholder';
import { DocumentsPage } from '../pages/shared/DocumentsPage';
import { NotificationsPage } from '../pages/shared/NotificationsPage';
import { PersonProfilePage } from '../pages/persona/PersonProfilePage';
import { CompanyProfilePage } from '../pages/empresa/CompanyProfilePage';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminEntitiesPage } from '../pages/admin/AdminEntitiesPage';
import { AdminEntityDetailPage } from '../pages/admin/AdminEntityDetailPage';
import { AdminDocumentsPage } from '../pages/admin/AdminDocumentsPage';
import { AdminModerationPage } from '../pages/admin/AdminModerationPage';
import { AdminSettingsPage } from '../pages/admin/AdminSettingsPage';
import { AdminAuditPage } from '../pages/admin/AdminAuditPage';

const PERSONA_NAV: NavItem[] = [
  { to: '/persona', label: 'Inicio', icon: 'home', end: true },
  { to: '/persona/documentos', label: 'Documentos', icon: 'file' },
  { to: '/persona/perfil', label: 'Perfil', icon: 'user' },
];
const EMPRESA_NAV: NavItem[] = [
  { to: '/empresa', label: 'Inicio', icon: 'home', end: true },
  { to: '/empresa/documentos', label: 'Documentos', icon: 'file' },
  { to: '/empresa/perfil', label: 'Empresa', icon: 'briefcase' },
];
const ADMIN_NAV: NavItem[] = [
  { to: '/admin', label: 'Resumen', icon: 'home', end: true },
  { to: '/admin/documentos', label: 'Documentos', icon: 'file' },
  { to: '/admin/empresas', label: 'Empresas', icon: 'briefcase' },
  { to: '/admin/personas', label: 'Personas', icon: 'user' },
  { to: '/admin/moderacion', label: 'Moderación', icon: 'chat' },
  { to: '/admin/configuracion', label: 'Ajustes', icon: 'settings' },
  { to: '/admin/auditoria', label: 'Auditoría', icon: 'shield' },
];

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/registro/persona" element={<RegisterPersonPage />} />
        <Route path="/registro/empresa" element={<RegisterCompanyPage />} />
      </Route>

      <Route element={<RequireAuth roles={['PERSONA']} />}>
        <Route path="/persona" element={<AppLayout nav={PERSONA_NAV} />}>
          <Route index element={<HomePlaceholder title="Turnos cerca de ti" />} />
          <Route path="documentos" element={<DocumentsPage />} />
          <Route path="perfil" element={<PersonProfilePage />} />
          <Route path="notificaciones" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route element={<RequireAuth roles={['EMPRESA']} />}>
        <Route path="/empresa" element={<AppLayout nav={EMPRESA_NAV} />}>
          <Route index element={<HomePlaceholder title="Panel de empresa" />} />
          <Route path="documentos" element={<DocumentsPage />} />
          <Route path="perfil" element={<CompanyProfilePage />} />
          <Route path="notificaciones" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route element={<RequireAuth roles={['ADMINISTRADOR']} />}>
        <Route path="/admin" element={<AppLayout nav={ADMIN_NAV} />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="documentos" element={<AdminDocumentsPage />} />
          <Route path="empresas" element={<AdminEntitiesPage kind="empresas" />} />
          <Route path="empresas/:id" element={<AdminEntityDetailPage kind="empresas" />} />
          <Route path="personas" element={<AdminEntitiesPage kind="personas" />} />
          <Route path="personas/:id" element={<AdminEntityDetailPage kind="personas" />} />
          <Route path="moderacion" element={<AdminModerationPage />} />
          <Route path="configuracion" element={<AdminSettingsPage />} />
          <Route path="auditoria" element={<AdminAuditPage />} />
          <Route path="notificaciones" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route path="/inicio" element={<Navigate to="/" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
