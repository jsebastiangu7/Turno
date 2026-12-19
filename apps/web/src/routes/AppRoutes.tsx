import { Navigate, Route, Routes } from 'react-router';
import { GuestOnly, RequireAuth } from '../guards/RequireAuth';
import { AppLayout, type NavItem } from '../layouts/AppLayout';
import { LandingPage } from '../pages/public/LandingPage';
import { LoginPage } from '../pages/public/LoginPage';
import { ForgotPasswordPage } from '../pages/public/ForgotPasswordPage';
import { ResetPasswordPage } from '../pages/public/ResetPasswordPage';
import { NotFoundPage } from '../pages/public/NotFoundPage';
import { RegisterPersonPage } from '../pages/public/RegisterPersonPage';
import { RegisterCompanyPage } from '../pages/public/RegisterCompanyPage';
import { PersonFeedPage } from '../pages/persona/PersonFeedPage';
import { PersonShiftDetailPage } from '../pages/persona/PersonShiftDetailPage';
import { MyShiftsPage } from '../pages/persona/MyShiftsPage';
import { CompanyDashboardPage } from '../pages/empresa/CompanyDashboardPage';
import { ShiftFormPage } from '../pages/empresa/ShiftFormPage';
import { CompanyShiftDetailPage } from '../pages/empresa/CompanyShiftDetailPage';
import { AdminShiftsPage } from '../pages/admin/AdminShiftsPage';
import { DocumentsPage } from '../pages/shared/DocumentsPage';
import { NotificationsPage } from '../pages/shared/NotificationsPage';
import { BillingPage } from '../pages/shared/BillingPage';
import { PersonProfilePage } from '../pages/persona/PersonProfilePage';
import { CompanyProfilePage } from '../pages/empresa/CompanyProfilePage';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminEntitiesPage } from '../pages/admin/AdminEntitiesPage';
import { AdminEntityDetailPage } from '../pages/admin/AdminEntityDetailPage';
import { AdminDocumentsPage } from '../pages/admin/AdminDocumentsPage';
import { AdminModerationPage } from '../pages/admin/AdminModerationPage';
import { AdminSettingsPage } from '../pages/admin/AdminSettingsPage';
import { AdminAuditPage } from '../pages/admin/AdminAuditPage';
import { AdminDiagnosticsPage } from '../pages/admin/AdminDiagnosticsPage';

const PERSONA_NAV: NavItem[] = [
  { to: '/persona', label: 'Turnos', icon: 'search', end: true },
  { to: '/persona/mis-turnos', label: 'Mis turnos', icon: 'check' },
  { to: '/persona/documentos', label: 'Documentos', icon: 'file' },
  { to: '/persona/perfil', label: 'Perfil', icon: 'user' },
];
const EMPRESA_NAV: NavItem[] = [
  { to: '/empresa', label: 'Turnos', icon: 'home', end: true },
  { to: '/empresa/turnos/nuevo', label: 'Publicar', icon: 'plus' },
  { to: '/empresa/documentos', label: 'Documentos', icon: 'file' },
  { to: '/empresa/perfil', label: 'Empresa', icon: 'briefcase' },
];
const ADMIN_NAV: NavItem[] = [
  { to: '/admin', label: 'Resumen', icon: 'home', end: true },
  { to: '/admin/documentos', label: 'Documentos', icon: 'file' },
  { to: '/admin/turnos', label: 'Turnos', icon: 'list' },
  { to: '/admin/empresas', label: 'Empresas', icon: 'briefcase' },
  { to: '/admin/personas', label: 'Personas', icon: 'user' },
  { to: '/admin/moderacion', label: 'Moderación', icon: 'chat' },
  { to: '/admin/configuracion', label: 'Ajustes', icon: 'settings' },
  { to: '/admin/auditoria', label: 'Auditoría', icon: 'shield' },
  { to: '/admin/diagnostico', label: 'Diagnóstico', icon: 'bolt' },
];

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/registro/persona" element={<RegisterPersonPage />} />
        <Route path="/registro/empresa" element={<RegisterCompanyPage />} />
        <Route path="/recuperar-contrasena" element={<ForgotPasswordPage />} />
      </Route>
      {/* Fuera de GuestOnly: el enlace del correo debe abrir aunque haya una sesión iniciada */}
      <Route path="/restablecer-contrasena" element={<ResetPasswordPage />} />

      <Route element={<RequireAuth roles={['PERSONA']} />}>
        <Route path="/persona" element={<AppLayout nav={PERSONA_NAV} />}>
          <Route index element={<PersonFeedPage />} />
          <Route path="turnos/:id" element={<PersonShiftDetailPage />} />
          <Route path="mis-turnos" element={<MyShiftsPage />} />
          <Route path="documentos" element={<DocumentsPage />} />
          <Route path="perfil" element={<PersonProfilePage />} />
          <Route path="notificaciones" element={<NotificationsPage />} />
          <Route path="cuentas/:id" element={<BillingPage />} />
        </Route>
      </Route>

      <Route element={<RequireAuth roles={['EMPRESA']} />}>
        <Route path="/empresa" element={<AppLayout nav={EMPRESA_NAV} />}>
          <Route index element={<CompanyDashboardPage />} />
          <Route path="turnos/nuevo" element={<ShiftFormPage />} />
          <Route path="turnos/:id" element={<CompanyShiftDetailPage />} />
          <Route path="documentos" element={<DocumentsPage />} />
          <Route path="perfil" element={<CompanyProfilePage />} />
          <Route path="notificaciones" element={<NotificationsPage />} />
          <Route path="cuentas/:id" element={<BillingPage />} />
        </Route>
      </Route>

      <Route element={<RequireAuth roles={['ADMINISTRADOR']} />}>
        <Route path="/admin" element={<AppLayout nav={ADMIN_NAV} />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="documentos" element={<AdminDocumentsPage />} />
          <Route path="turnos" element={<AdminShiftsPage />} />
          <Route path="empresas" element={<AdminEntitiesPage kind="empresas" />} />
          <Route path="empresas/:id" element={<AdminEntityDetailPage kind="empresas" />} />
          <Route path="personas" element={<AdminEntitiesPage kind="personas" />} />
          <Route path="personas/:id" element={<AdminEntityDetailPage kind="personas" />} />
          <Route path="moderacion" element={<AdminModerationPage />} />
          <Route path="configuracion" element={<AdminSettingsPage />} />
          <Route path="auditoria" element={<AdminAuditPage />} />
          <Route path="diagnostico" element={<AdminDiagnosticsPage />} />
          <Route path="notificaciones" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route path="/inicio" element={<Navigate to="/" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
