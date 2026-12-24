import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Link } from 'react-router';
import { Logo } from '../../../components/Logo';
import { Icon } from '../../../components/Icon';
import { MENU, type MenuAudience } from './content';

type AudienceId = MenuAudience['id'];

/**
 * Cabecera y menú de la landing. En computador, "Empresas" y "Personas" despliegan un panel que baja
 * desde la cabecera; al pasar de uno a otro el panel se queda y el contenido se desliza hacia ese lado.
 * En pantallas angostas es una cortina de pantalla completa con los dos públicos como pestañas.
 */
export function SiteMenu() {
  const [open, setOpen] = useState<AudienceId | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [tab, setTab] = useState<AudienceId>('empresas');
  const root = useRef<HTMLElement>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  const closeTimer = useRef(0);

  // El contenido sigue visible mientras el panel se cierra
  const [shown, setShown] = useState<AudienceId>('empresas');
  const show = useCallback((id: AudienceId) => {
    window.clearTimeout(closeTimer.current);
    setShown(id);
    setOpen(id);
  }, []);
  const closeAll = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    setOpen(null);
    setDrawer(false);
  }, []);

  const active = open !== null || drawer;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      closeAll();
      lastTrigger.current?.focus({ preventScroll: true });
    };
    const onDown = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) closeAll();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [active, closeAll]);

  // La cortina ocupa toda la pantalla: la página no se desplaza detrás, y se cierra al ensanchar la ventana
  useEffect(() => {
    if (!drawer) return;
    document.documentElement.classList.add('lp-locked');
    const wide = window.matchMedia('(min-width: 1080px)');
    wide.addEventListener('change', closeAll);
    return () => {
      document.documentElement.classList.remove('lp-locked');
      wide.removeEventListener('change', closeAll);
    };
  }, [drawer, closeAll]);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const hover = (id: AudienceId | null) => (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    if (id) show(id);
    else {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = window.setTimeout(() => setOpen(null), 180);
    }
  };

  return (
    <header ref={root} className="lp-nav" data-open={active || undefined} onPointerLeave={hover(null)}>
      <div className="lp-nav-bar">
        <Link to="/" className="lp-nav-logo" aria-label="Turnea, inicio" onClick={closeAll}>
          <Logo />
        </Link>
        <nav className="lp-nav-links" aria-label="Secciones">
          {MENU.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-expanded={open === m.id}
              aria-controls="menu-panel"
              onPointerEnter={hover(m.id)}
              onClick={(e) => {
                lastTrigger.current = e.currentTarget;
                // Con mouse ya se abrió al pasar por encima; con teclado o táctil el clic alterna
                const byMouse = (e.nativeEvent as globalThis.PointerEvent).pointerType === 'mouse';
                if (open === m.id && !byMouse) setOpen(null);
                else show(m.id);
              }}
            >
              {m.label}
              <Icon name="chevron" size={16} />
            </button>
          ))}
          <Link to="#precios" onPointerEnter={hover(null)} onClick={closeAll}>
            Precios
          </Link>
          <Link to="#preguntas" onPointerEnter={hover(null)} onClick={closeAll}>
            Preguntas
          </Link>
        </nav>
        <div className="lp-nav-actions">
          <Link to="/login" className="btn btn-sm btn-secondary">
            Ingresar
          </Link>
          <Link to="/registro/persona" className="btn btn-sm btn-persona-soft lp-hide-sm">
            Busco turnos
          </Link>
          <Link to="/registro/empresa" className="btn btn-sm lp-hide-xs">
            Publicar gratis
          </Link>
          <button
            type="button"
            className="lp-burger"
            aria-expanded={drawer}
            aria-controls="menu-drawer"
            aria-label={drawer ? 'Cerrar menú' : 'Abrir menú'}
            onClick={(e) => {
              lastTrigger.current = e.currentTarget;
              setOpen(null);
              setDrawer(!drawer);
            }}
          >
            <span />
            <span />
          </button>
        </div>
      </div>

      <div
        id="menu-panel"
        className="lp-panel"
        data-open={open !== null || undefined}
        inert={open === null}
        onPointerEnter={(e) => e.pointerType === 'mouse' && window.clearTimeout(closeTimer.current)}
      >
        <div className="lp-panel-clip">
          {MENU.map((m, side) => (
            <div key={m.id} className="lp-panel-view" data-side={side} data-active={shown === m.id || undefined} inert={shown !== m.id}>
              <MenuGroups audience={m} onNavigate={closeAll} />
              <MenuCta audience={m} onNavigate={closeAll} />
            </div>
          ))}
        </div>
      </div>

      <div id="menu-drawer" className="lp-drawer" data-open={drawer || undefined} inert={!drawer}>
        <div className="lp-drawer-tabs" role="group" aria-label="Menú para" data-tab={tab}>
          {MENU.map((m) => (
            <button key={m.id} type="button" aria-pressed={tab === m.id} onClick={() => setTab(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="lp-drawer-views">
          {MENU.map((m, side) => (
            <div key={m.id} className="lp-drawer-view" data-side={side} data-active={tab === m.id || undefined} inert={tab !== m.id}>
              <MenuGroups audience={m} onNavigate={closeAll} />
              <MenuCta audience={m} onNavigate={closeAll} />
            </div>
          ))}
        </div>
      </div>
      <div className="lp-scrim" data-open={open !== null || undefined} aria-hidden="true" />
    </header>
  );
}

function MenuGroups({ audience, onNavigate }: { audience: MenuAudience; onNavigate: () => void }) {
  let i = 0;
  return audience.groups.map((g) => (
    <div key={g.title} className="lp-menu-group">
      <p>{g.title}</p>
      <ul>
        {g.links.map((l) => (
          <li key={l.label} style={{ '--i': i++ } as CSSProperties}>
            <Link to={l.href} onClick={onNavigate}>
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  ));
}

function MenuCta({ audience: { id, cta }, onNavigate }: { audience: MenuAudience; onNavigate: () => void }) {
  return (
    <div className={`lp-menu-cta lp-menu-cta-${id}`}>
      <strong>{cta.title}</strong>
      <span>{cta.text}</span>
      <Link to={cta.to} className="btn btn-sm btn-light" onClick={onNavigate}>
        {cta.label}
      </Link>
    </div>
  );
}
