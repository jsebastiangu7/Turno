import { useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { Logo } from '../../components/Logo';
import { Icon } from '../../components/Icon';
import { useHashSections } from '../../hooks/useHashSections';
import { useReveal } from '../../hooks/useReveal';
import { useScrollProgress } from '../../hooks/useScrollProgress';
import { SiteMenu } from './landing/SiteMenu';
import { Journey } from './landing/Journey';
import { FEATURES, HeroStage, WeekScene } from './landing/Scenes';
import { COMPARISON, FAQS, PERSON_POINTS, PLANS, SECTORS, STATS, STEPS, STUDENT_POINTS } from './landing/content';
import './landing/landing.css';

/**
 * Landing pública de Turnea. Orden: hero con vista del producto, cifras, recorrido por el mapa,
 * funciones en tarjetas que se apilan, antes/después, pasos, portal de personas, universitarios,
 * sectores y cobertura, precios, preguntas, cierre y pie. Los textos viven en landing/content.ts.
 */

const YEAR = new Date().getFullYear();
const order = (i: number) => ({ '--i': i }) as CSSProperties;

export function LandingPage() {
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  useHashSections();
  return (
    <div className="lp" ref={root}>
      <SiteMenu />
      <main>
        <Hero />
        <Journey />
        <Features />
        <Comparison />
        <Steps />
        <PersonPortal />
        <Students />
        <Sectors />
        <Pricing />
        <Faq />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}

function Hero() {
  const ref = useScrollProgress<HTMLElement>(undefined, 0.5);
  return (
    <section className="lp-hero" ref={ref}>
      <div className="container">
        <h1>
          <span className="lp-rise">
            <span style={order(0)}>Publica el turno.</span>
          </span>{' '}
          <span className="lp-rise lp-hero-accent">
            <span style={order(1)}>Llénalo con gente</span>
          </span>{' '}
          <span className="lp-rise lp-hero-accent">
            <span style={order(2)}>que vive cerca.</span>
          </span>
        </h1>
        <p className="lead">
          Turnea muestra tu turno primero a las personas verificadas más cercanas. Ellas aceptan en segundos y tú sigues cada cupo en vivo.
        </p>
        <div className="lp-hero-cta">
          <Link to="/registro/empresa" className="btn btn-lg">
            Publica tu primer evento gratis
          </Link>
          <Link to="/registro/persona" className="btn btn-lg btn-persona">
            Busco turnos
          </Link>
        </div>
        <HeroStage />
        <dl className="lp-stats">
          {STATS.map((s, i) => (
            <div key={s.label} data-reveal style={order(i)}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Features() {
  const ref = useScrollProgress<HTMLDivElement>();
  return (
    <section className="lp-section" id="funciones">
      <div className="container">
        <div className="lp-head" data-reveal>
          <h2>Todo lo que necesitas para el día del evento</h2>
          <p>Las mismas funciones en todos los planes.</p>
        </div>
        <div className="lp-stack" ref={ref} style={{ '--n': FEATURES.length } as CSSProperties}>
          {FEATURES.map((f, i) => (
            <div key={f.id} className="lp-stack-item" style={order(i)}>
              {/* El ancla no puede ser la tarjeta: al quedar fija, su posición cambia con el scroll */}
              <span id={f.id} className="lp-anchor" />
              <article className="lp-feature" data-tone={i % 2 ? 'warm' : 'cool'}>
                <div className="lp-feature-copy">
                  <span className="lp-ic">
                    <Icon name={f.icon} size={24} />
                  </span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                  <ul className="lp-checks">
                    {f.points.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div className="lp-feature-scene" aria-hidden="true" data-reveal>
                  {f.scene}
                </div>
              </article>
            </div>
          ))}
        </div>
        <div className="lp-duo">
          <article data-reveal>
            <Icon name="shield" size={26} />
            <div>
              <h3>Documentos verificados</h3>
              <p>Revisamos los documentos antes de que una persona pueda aceptar turnos.</p>
            </div>
          </article>
          <article data-reveal style={order(1)}>
            <Icon name="shirt" size={26} />
            <div>
              <h3>Dotación y alimentación</h3>
              <p>Tallas para uniformes y alertas de alergias sin hojas de cálculo.</p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

function Comparison() {
  return (
    <section className="lp-section lp-tint" id="antes-y-despues">
      <div className="container">
        <div className="lp-head" data-reveal>
          <h2>Deja de coordinar personal por chat</h2>
        </div>
        <div className="lp-versus">
          <div className="lp-versus-heads" aria-hidden="true">
            <span>Sin Turnea</span>
            <span>Con Turnea</span>
          </div>
          {COMPARISON.map((c) => (
            <div key={c.with} className="lp-versus-row" data-reveal>
              <p className="no">
                <span className="sr-only">Sin Turnea: </span>
                <span className="strike">{c.without}</span>
              </p>
              <p className="yes">
                <span className="sr-only">Con Turnea: </span>
                <Icon name="check" size={20} />
                {c.with}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Steps() {
  const ref = useScrollProgress<HTMLElement>();
  return (
    <section className="lp-section" id="como" ref={ref}>
      <div className="container">
        <div className="lp-head" data-reveal>
          <h2>Tu primer turno en 3 pasos</h2>
        </div>
        <ol className="lp-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} data-reveal style={order(i)}>
              <span className="lp-step-n" aria-hidden="true">
                {i + 1}
              </span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
        <div className="lp-center" data-reveal>
          <Link to="/registro/empresa" className="btn btn-lg">
            Registrar mi empresa
          </Link>
        </div>
      </div>
    </section>
  );
}

/** La frase se completa al cruzar: un círculo naranja crece con el scroll y lleva al mundo de Persona. */
function PersonPortal() {
  const ref = useScrollProgress<HTMLElement>();
  return (
    <section className="lp-portal" id="personas" data-land="end" ref={ref}>
      <div className="lp-portal-stage">
        <h2 className="sr-only">Con Turnea, quedarte sin empleo no te deja sin trabajo.</h2>
        <p className="lp-portal-before" aria-hidden="true">
          Quedarte sin empleo
        </p>
        <div className="lp-portal-world">
          <div className="container">
            <p className="lp-portal-after" aria-hidden="true">
              <span>Quedarte sin empleo</span>
              no te deja sin trabajo.
            </p>
            <div className="lp-portal-body">
              <p className="lead">
                Con Turnea creas tu perfil una vez, subes tus documentos y recibes turnos cerca de ti. Sin costo y sin instalar nada.
              </p>
              <ul>
                {PERSON_POINTS.map((p) => (
                  <li key={p.text}>
                    <Icon name={p.icon} size={24} />
                    {p.text}
                  </li>
                ))}
              </ul>
              <Link to="/registro/persona" className="btn btn-lg btn-dark">
                Crear mi perfil gratis
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Students() {
  return (
    <section className="lp-section" id="universitarios">
      <div className="container lp-student">
        <div>
          <h2 data-reveal>¿Estudias? Gana ingresos extra sin descuidar tus clases.</h2>
          <p className="lead" data-reveal>
            Turnea es ideal para estudiantes universitarios: tomas turnos por horas cuando tienes tiempo libre y dejas de lado los que se
            cruzan con tus clases. Sin horarios fijos ni compromisos de meses.
          </p>
          <dl>
            {STUDENT_POINTS.map((p, i) => (
              <div key={p.title} data-reveal style={order(i)}>
                <dt>{p.title}</dt>
                <dd>{p.text}</dd>
              </div>
            ))}
          </dl>
          <Link to="/registro/persona" className="btn btn-lg btn-persona">
            Crear mi perfil de estudiante
          </Link>
          <p className="small muted lp-student-note">Debes ser mayor de edad. Registrarte es gratis.</p>
        </div>
        <div data-reveal>
          <WeekScene />
        </div>
      </div>
    </section>
  );
}

function Sectors() {
  const ref = useScrollProgress<HTMLElement>(undefined, 0);
  return (
    <section className="lp-section lp-sectors" id="sectores" ref={ref}>
      <div className="container">
        <div className="lp-head" data-reveal>
          <h2>Para negocios con picos de demanda</h2>
          <p>No solo eventos: cualquier turno por horas que necesite gente cerca.</p>
        </div>
      </div>
      {SECTORS.map((line, i) => (
        <ul key={line[0]} className="lp-sector-line" data-dir={i ? 'right' : 'left'}>
          {line.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      ))}
      <div className="container">
        <p className="lp-coverage" data-reveal>
          <strong>Funciona en cualquier ciudad de Colombia</strong> donde haya empresas publicando y personas registradas. Mientras más
          personas se registran en tu zona, más rápido se llenan los cupos.
        </p>
      </div>
    </section>
  );
}

function Pricing() {
  const [audience, setAudience] = useState<'empresas' | 'personas'>('empresas');
  return (
    <section className="lp-section lp-tint" id="precios">
      <div className="container">
        <div className="lp-head" data-reveal>
          <h2>Paga por eventos, no por persona</h2>
          <div className="lp-toggle" role="tablist" aria-label="Precios para" data-value={audience}>
            <button role="tab" aria-selected={audience === 'empresas'} onClick={() => setAudience('empresas')}>
              Empresas
            </button>
            <button role="tab" aria-selected={audience === 'personas'} onClick={() => setAudience('personas')}>
              Personas
            </button>
          </div>
        </div>
        {audience === 'empresas' ? (
          <>
            <div className="lp-plans">
              {PLANS.map((p, i) => (
                <article key={p.name} className={`lp-plan ${p.hot ? 'hot' : ''}`} style={order(i)}>
                  <h3>{p.name}</h3>
                  {p.hot && <span className="lp-plan-tag">Recomendado para agencias</span>}
                  <div className="lp-price">
                    {p.price} <small>/ mes</small>
                  </div>
                  <strong className="lp-plan-ev">{p.events}</strong>
                  <ul className="lp-checks">
                    <li>Todas las funciones</li>
                    <li>Cupos ilimitados</li>
                    <li>{p.support}</li>
                  </ul>
                  <Link to="/registro/empresa" className={`btn btn-block ${p.hot ? 'btn-light' : 'btn-secondary'}`}>
                    {p.cta}
                  </Link>
                </article>
              ))}
            </div>
            <p className="small muted lp-center">Precios en pesos colombianos. Más de 40 eventos al mes: precio a convenir.</p>
          </>
        ) : (
          <article className="lp-plan lp-plan-single">
            <h3>Personas</h3>
            <div className="lp-price">
              $0 <small>siempre</small>
            </div>
            <ul className="lp-checks">
              <li>Registro y postulaciones gratis</li>
              <li>Turnea no descuenta nada de tu pago</li>
              <li>La empresa te paga directamente</li>
            </ul>
            <Link to="/registro/persona" className="btn btn-block btn-persona">
              Crear mi perfil
            </Link>
          </article>
        )}
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="lp-section" id="preguntas">
      <div className="container lp-faq">
        <h2 data-reveal>Lo que nos preguntan antes de empezar</h2>
        <div>
          {FAQS.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Icon name="plus" size={20} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="lp-closing">
      <div className="container">
        <div className="lp-closing-card" data-reveal>
          <h2>¿Tienes un evento este mes?</h2>
          <p>Publícalo gratis y mira quién está cerca antes de pagar nada.</p>
          <div className="lp-hero-cta">
            <Link to="/registro/empresa" className="btn btn-lg btn-light">
              Registrar mi empresa
            </Link>
            <Link to="/registro/persona" className="btn btn-lg btn-persona">
              Busco turnos
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="lp-footer">
      <div className="container lp-footer-grid">
        <div>
          <Logo tone="light" />
          <p>
            Conecta empresas que necesitan personal por horas con personas cercanas. Turnea no es empleador ni Empresa de Servicios
            Temporales.
          </p>
        </div>
        <div>
          <h4>Navegación</h4>
          <Link to="#como">Cómo funciona</Link>
          <Link to="#funciones">Funciones</Link>
          <Link to="#precios">Precios</Link>
          <Link to="#preguntas">Preguntas</Link>
        </div>
        <div>
          <h4>Acceso</h4>
          <Link to="/login">Ingresar</Link>
          <Link to="/registro/empresa">Registrar empresa</Link>
          <Link to="/registro/persona">Crear perfil de persona</Link>
        </div>
      </div>
      <div className="container lp-footer-bottom">© {YEAR} Turnea · Colombia</div>
    </footer>
  );
}
