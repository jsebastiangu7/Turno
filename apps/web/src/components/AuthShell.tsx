import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Logo } from './Logo';
import { Icon } from './Icon';

/**
 * Marco de ingreso y registro: panel con el color del perfil (como el hero de la landing)
 * y el formulario al lado. En móvil solo se ve el formulario.
 */
export function AuthShell({
  theme,
  title,
  points,
  wide,
  children,
}: {
  theme?: 'empresa' | 'persona';
  title: string;
  points: string[];
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="auth-page" data-theme={theme}>
      <aside className="auth-aside" style={theme ? undefined : { background: 'var(--empresa)', color: '#fff' }}>
        <Link to="/" aria-label="Turnea, inicio">
          <Logo tone={theme === 'persona' ? 'mono' : 'light'} />
        </Link>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h2>{title}</h2>
          <ul>
            {points.map((p) => (
              <li key={p}>
                <Icon name="check" size={20} />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <small style={{ opacity: 0.75, position: 'relative', zIndex: 1 }}>Turnea no es empleador ni Empresa de Servicios Temporales.</small>
      </aside>
      <main className="auth-main">
        <div className={`auth-card card stack ${wide ? 'wide' : ''}`}>
          <Link to="/" className="auth-mobile-logo" aria-label="Turnea, inicio">
            <Logo size={28} />
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}
