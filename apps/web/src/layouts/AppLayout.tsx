import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { notificationsService } from '../services/notifications.service';
import { useAuth } from '../contexts/AuthContext';
import { useColorMode } from '../contexts/ColorModeContext';
import { useSlidingPill } from '../hooks/useSlidingPill';
import { Icon } from '../components/Icon';
import { Logo } from '../components/Logo';
import { PageEyebrowContext } from '../components/ui';
import { ROLE_LABEL, ROLE_THEME, homeFor } from '../utils/roles';

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
}

/**
 * Estructura común de la aplicación autenticada, con el mismo lenguaje visual de la landing.
 * El color del perfil (data-theme: Empresa #033F73, Persona #F28907, Admin neutro) se usa en la
 * franja superior, la etiqueta del perfil, la navegación activa y la cabecera de cada página.
 */
export function AppLayout({ nav }: { nav: NavItem[] }) {
  const { user, logout, reload } = useAuth();
  const { mode, toggle } = useColorMode();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const topNav = useRef<HTMLElement>(null);
  const bottomNav = useRef<HTMLElement>(null);
  useSlidingPill(topNav, pathname);
  useSlidingPill(bottomNav, pathname);
  const notif = useQuery({
    queryKey: ['notifications-count'],
    queryFn: notificationsService.list,
    refetchInterval: 60_000,
    enabled: !!user,
  });
  // Una notificación nueva suele ser un cambio de estado (cuenta activada, documento aprobado):
  // se relee el usuario para que banners y permisos se actualicen sin volver a iniciar sesión.
  const unread = notif.data?.unreadCount;
  const prevUnread = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (unread === undefined) return;
    if (prevUnread.current !== undefined && unread > prevUnread.current) void reload().catch(() => undefined);
    prevUnread.current = unread;
  }, [unread, reload]);
  if (!user) return null;
  const theme = ROLE_THEME[user.role];
  // Tema oscuro y marca de agua son de los paneles de Empresa y Persona
  const isMember = user.role !== 'ADMINISTRADOR';
  const name = user.person ? user.person.firstName : user.company ? user.company.tradeName : user.email;

  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div data-theme={theme} className="app-shell">
      {isMember && (
        <div className="watermark" aria-hidden="true">
          <Logo showName={false} />
        </div>
      )}
      <header className="app-header">
        <div className="container">
          <Link to={homeFor(user.role)} className="brand" aria-label={`Turnea, inicio de ${ROLE_LABEL[user.role]}`}>
            <Logo size={30} />
            <span className="brand-tag">{ROLE_LABEL[user.role]}</span>
          </Link>
          <nav ref={topNav} className="nav" aria-label="Principal">
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <span className="header-spacer" />
          <Link to={`${homeFor(user.role)}/notificaciones`} className="header-btn header-icon" aria-label="Notificaciones">
            <Icon name="bell" size={18} />
            {!!notif.data?.unreadCount && <span className="header-count">{notif.data.unreadCount}</span>}
          </Link>
          {isMember && (
            <button
              type="button"
              className="header-btn header-icon"
              onClick={toggle}
              aria-label={mode === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              title={mode === 'dark' ? 'Tema claro' : 'Tema oscuro'}
            >
              <Icon name={mode === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>
          )}
          <span className="header-user" title={name}>
            <span className="avatar" aria-hidden="true">
              {initials}
            </span>
            <span className="header-name">{name}</span>
          </span>
          <button
            className="header-btn"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            Salir
          </button>
        </div>
      </header>
      <main className="app-main">
        <div className="container">
          <PageEyebrowContext.Provider value={`Turnea · ${ROLE_LABEL[user.role]}`}>
            <Outlet />
          </PageEyebrowContext.Provider>
        </div>
      </main>
      <nav ref={bottomNav} className="bottom-nav" aria-label="Navegación móvil">
        {nav.slice(0, 5).map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end}>
            <Icon name={item.icon} />
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
