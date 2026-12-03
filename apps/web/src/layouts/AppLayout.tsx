import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../contexts/AuthContext';
import { Icon } from '../components/Icon';
import { ROLE_LABEL, ROLE_THEME, homeFor } from '../utils/roles';

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
}

/**
 * Estructura común de la aplicación autenticada. El color de cabecera y acentos
 * cambia según el perfil (data-theme): Empresa #033F73, Persona #F28907, Admin neutro.
 */
export function AppLayout({ nav }: { nav: NavItem[] }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  const theme = ROLE_THEME[user.role];
  const name = user.person ? user.person.firstName : user.company ? user.company.tradeName : user.email;

  return (
    <div data-theme={theme}>
      <header className="app-header">
        <div className="container">
          <Link to={homeFor(user.role)} className="brand">
            Turno <span className="brand-tag">{ROLE_LABEL[user.role]}</span>
          </Link>
          <nav className="nav" aria-label="Principal">
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <span className="header-spacer" />
          <span className="header-user">{name}</span>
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
          <Outlet />
        </div>
      </main>
      <nav className="bottom-nav" aria-label="Navegación móvil">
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
