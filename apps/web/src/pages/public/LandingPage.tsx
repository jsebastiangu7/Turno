import { useState } from 'react';
import { Link } from 'react-router';
import { Logo } from '../../components/Logo';
import { Icon } from '../../components/Icon';

/**
 * Landing pública de Turnea. Orden de secciones: cabecera con anclas, hero con cifras y vista del
 * producto, tres razones numeradas + perfiles, antes/después, pasos, funciones, personas, sectores,
 * cobertura, precios, preguntas frecuentes, cierre y pie.
 */

const YEAR = new Date().getFullYear();

const STATS = [
  { value: '$0', label: 'hasta 2 eventos al mes' },
  { value: '0 %', label: 'comisión sobre pagos' },
  { value: '∞', label: 'cupos por evento' },
  { value: '1 km', label: 'radio inicial, crece solo' },
];

const REASONS = [
  {
    n: '01',
    title: 'Publicas en minutos',
    text: 'Lugar, fecha, horario, pago y cupos. El turno se muestra de inmediato a las personas cercanas.',
  },
  {
    n: '02',
    title: 'Llega gente de cerca',
    text: 'Turnea busca primero a 1 km y amplía el radio hasta cubrir tus cupos. Menos transporte, menos inasistencias.',
  },
  {
    n: '03',
    title: 'Controlas el día',
    text: 'Aviso antes del inicio, llegada y salida registradas e inasistencias marcadas en el historial.',
  },
];

const WITHOUT = [
  'Grupos de WhatsApp con cientos de mensajes y nadie confirma.',
  'No sabes quién va a llegar ni si tiene sus documentos al día.',
  'Personas que viven a dos horas del evento y llegan tarde.',
  'Hojas de cálculo para tallas, alergias y asistencia.',
];
const WITH = [
  'Un turno publicado con cupos que se llenan sin sobreasignar.',
  'Documentos revisados por el equipo de Turnea antes de aceptar turnos.',
  'Candidatos ordenados por distancia al lugar del turno.',
  'Tallas, alergias, llegada y salida en el mismo panel.',
];

const STEPS = [
  {
    n: '1',
    title: 'Registra tu empresa',
    text: 'Datos de la empresa y documentos. Mientras validamos puedes preparar turnos como borrador.',
  },
  { n: '2', title: 'Publica el turno', text: 'Define cupos, pago fijo o negociable, aptitudes, dotación y alimentación.' },
  { n: '3', title: 'Recibe y coordina', text: 'Las personas cercanas aceptan o te contraofertan. Tú decides y sigues el día en vivo.' },
];

const FEATURES = [
  { icon: 'pin', title: 'Cercanía primero', text: 'Radio progresivo: 1, 3, 5, 10 y 20 km hasta cubrir tus cupos.' },
  { icon: 'shield', title: 'Documentos verificados', text: 'Revisamos los documentos antes de que una persona pueda aceptar turnos.' },
  {
    icon: 'users',
    title: 'Cupos sin sobreasignar',
    text: 'Pide 1 o 50 personas: cada cupo se ocupa una sola vez, aunque acepten al mismo tiempo.',
  },
  { icon: 'chat', title: 'Contraofertas', text: 'En turnos negociables la persona propone su tarifa y tú aceptas o rechazas.' },
  { icon: 'clock', title: 'Asistencia en vivo', text: 'Aviso 60 minutos antes, registro de llegada y salida, e inasistencias.' },
  { icon: 'shirt', title: 'Dotación y alimentación', text: 'Tallas para uniformes y alertas de alergias sin hojas de cálculo.' },
];

const PERSON_POINTS = [
  'Turnos cerca de tu casa, ordenados por distancia.',
  'Pago, horario y lo que te entregan, antes de aceptar.',
  'Propón tu tarifa en los turnos negociables.',
  'Tu ubicación exacta nunca se muestra a la empresa.',
];

const STUDENT_POINTS = [
  {
    icon: 'clock',
    title: 'Tú manejas tu tiempo',
    text: 'Aceptas solo los turnos que encajan con tu horario de clases: noches, fines de semana o vacaciones.',
  },
  {
    icon: 'pin',
    title: 'Cerca de donde estés',
    text: 'Registra la ubicación de tu casa o de tu universidad y ve primero los turnos más cercanos.',
  },
  {
    icon: 'star',
    title: 'Experiencia para tu hoja de vida',
    text: 'Eventos, servicio, logística: cada turno terminado queda en tu historial.',
  },
];

const SECTORS = [
  'Eventos',
  'Activaciones de marca (BTL)',
  'Ferias',
  'Restaurantes',
  'Hoteles',
  'Logística',
  'Bodegas e inventarios',
  'Atención al cliente',
  'Aseo y mantenimiento',
  'Montajes',
  'Temporadas',
];

const PLANS = [
  { name: 'Gratis', price: '$0', events: '2 eventos al mes', support: 'Soporte por correo', cta: 'Empezar gratis' },
  { name: 'Básico', price: '$60.000', events: '5 eventos al mes', support: 'Soporte por correo', cta: 'Elegir Básico' },
  {
    name: 'Profesional',
    price: '$150.000',
    events: '15 eventos al mes',
    support: 'Soporte por WhatsApp',
    cta: 'Elegir Profesional',
    hot: true,
  },
  { name: 'Agencia', price: '$350.000', events: '40 eventos al mes', support: 'Soporte prioritario', cta: 'Elegir Agencia' },
];

const FAQS = [
  [
    '¿Puedo usar Turnea si estoy estudiando?',
    'Sí. Turnea es ideal para universitarios: tú decides qué turnos tomar según tu horario de clases. Solo necesitas ser mayor de edad.',
  ],
  [
    '¿Turnea contrata a las personas?',
    'No. Turnea es un puente: no es empleador ni Empresa de Servicios Temporales. La relación y el pago son directos entre la empresa y la persona.',
  ],
  [
    '¿Qué cuenta como un evento?',
    'Una publicación con su fecha, lugar y todos los cupos que necesites. Si el evento dura varios días, cada jornada cuenta aparte.',
  ],
  ['¿Hay límite de cupos?', 'No, en ningún plan. Todos los planes tienen las mismas funciones; cambian los eventos al mes y el soporte.'],
  ['¿Cuánto le cuesta a una persona?', 'Nada. Registrarse, postularse y trabajar es gratis, y Turnea nunca descuenta del pago.'],
  ['¿Quién le paga a la persona?', 'La empresa, directamente. Por eso pedimos el RUT vigente en el perfil de la persona.'],
  [
    '¿Si cancelo un turno lo pierdo?',
    'Puedes volver a tomarlo después de unos segundos si aún hay cupo. Las cancelaciones quedan en tu historial.',
  ],
  ['¿Necesito instalar algo?', 'No. Turnea funciona desde el navegador del celular o del computador.'],
];

function HeroMockup() {
  return (
    <div className="mock" aria-label="Ejemplo de la vista de empresa" role="img">
      <div className="mock-bar">
        <span />
        <span />
        <span />
        <b>Turnea · Vista empresa</b>
      </div>
      <div className="mock-body">
        <div className="mock-shift">
          <div className="row-between">
            <small>Sáb · 2:00 p. m. a 8:00 p. m.</small>
            <span className="badge badge-success">Publicado</span>
          </div>
          <strong>Activación de marca en centro comercial</strong>
          <div className="slots-bar">
            <span style={{ width: '75%' }} />
          </div>
          <div className="row-between small">
            <span className="muted">Cupos confirmados</span>
            <b>6 de 8</b>
          </div>
        </div>
        <ul className="mock-people">
          {[
            ['LG', 'Laura G.', '1,2 km', 'Confirmada'],
            ['AM', 'Andrés M.', '2,4 km', 'Confirmado'],
            ['VR', 'Valentina R.', '3,1 km', 'Contraoferta'],
          ].map(([ini, name, km, st]) => (
            <li key={name}>
              <span className="avatar">{ini}</span>
              <span className="grow">
                <b>{name}</b>
                <small>A {km} del evento</small>
              </span>
              <span className={`badge ${st === 'Contraoferta' ? 'badge-warning' : 'badge-info'}`}>{st}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mock-toast">
        <Icon name="bell" size={18} />
        <span>
          <b>Nueva persona confirmada</b>
          <small>Andrés M. tomó un cupo · a 2,4 km</small>
        </span>
      </div>
    </div>
  );
}

export function LandingPage() {
  const [audience, setAudience] = useState<'empresas' | 'personas'>('empresas');
  return (
    <div className="lp">
      <header className="lp-nav">
        <div className="container">
          <Link to="/" aria-label="Turnea, inicio">
            <Logo />
          </Link>
          <nav aria-label="Secciones">
            <a href="#como">Cómo funciona</a>
            <a href="#funciones">Funciones</a>
            <a href="#personas">Personas</a>
            <a href="#universitarios">Universitarios</a>
            <a href="#precios">Precios</a>
            <a href="#preguntas">Preguntas</a>
          </nav>
          <span className="header-spacer" />
          <div className="lp-nav-actions">
            <Link to="/login" className="btn btn-sm btn-secondary">
              Ingresar
            </Link>
            <Link to="/registro/persona" className="btn btn-sm btn-persona-soft lp-hide-sm">
              Busco turnos
            </Link>
            <Link to="/registro/empresa" className="btn btn-sm">
              Publicar gratis
            </Link>
          </div>
        </div>
      </header>

      <section className="lp-hero">
        <div className="container lp-hero-grid">
          <div>
            <span className="eyebrow">Personal por horas para eventos, logística y servicios</span>
            <h1>
              Publica el turno. <span className="grad-text">Llénalo con gente que vive cerca.</span>
            </h1>
            <p className="lead">
              Turnea muestra tu turno primero a las personas verificadas más cercanas. Ellas aceptan en segundos y tú sigues cada cupo en
              vivo. La relación es directa entre empresa y persona.
            </p>
            <div className="row">
              <Link to="/registro/empresa" className="btn btn-lg">
                Publica tu primer evento gratis
              </Link>
              <Link to="/registro/persona" className="btn btn-lg btn-persona">
                Busco turnos
              </Link>
            </div>
            <p className="small lp-hero-note">
              ¿Ya tienes cuenta? <Link to="/login">Ingresa aquí</Link>
            </p>
            <dl className="lp-stats">
              {STATS.map((s) => (
                <div key={s.label}>
                  <dt>{s.value}</dt>
                  <dd>{s.label}</dd>
                </div>
              ))}
            </dl>
          </div>
          <HeroMockup />
        </div>
      </section>

      <section className="lp-section">
        <div className="container">
          <div className="lp-head center">
            <span className="eyebrow">Por qué Turnea</span>
            <h2>Tu turno se llena solo, con gente de la zona</h2>
          </div>
          <div className="lp-grid-3">
            {REASONS.map((r) => (
              <article key={r.n} className="lp-card">
                <span className="lp-num">{r.n}</span>
                <h3>{r.title}</h3>
                <p>{r.text}</p>
              </article>
            ))}
          </div>
          <div className="lp-grid-2" style={{ marginTop: 20 }}>
            <article className="lp-aud lp-aud-empresa">
              <h3>Para tu empresa</h3>
              <p>Agencias, restaurantes, bodegas y cualquier negocio con picos de demanda.</p>
              <ul className="lp-checks">
                <li>Pide 1 o 50 personas en una sola publicación.</li>
                <li>Ve primero a los candidatos más cercanos.</li>
                <li>Pagas por eventos, no por persona.</li>
              </ul>
              <Link to="/registro/empresa" className="btn">
                Registrar mi empresa
              </Link>
            </article>
            <article className="lp-aud lp-aud-persona">
              <h3>Para ti que buscas trabajo</h3>
              <p>Universitarios, personas entre empleos o quien quiera un ingreso extra: turnos por horas, en los días que tú eliges.</p>
              <ul className="lp-checks">
                <li>Gratis, siempre.</li>
                <li>Acepta o propone tu tarifa.</li>
                <li>Tu historial viaja contigo.</li>
              </ul>
              <Link to="/registro/persona" className="btn btn-dark">
                Crear mi perfil
              </Link>
            </article>
          </div>
        </div>
      </section>

      <section className="lp-section lp-soft">
        <div className="container">
          <div className="lp-head center">
            <span className="eyebrow">Antes y después</span>
            <h2>Deja de coordinar personal por chat</h2>
          </div>
          <div className="lp-grid-2">
            <article className="lp-vs lp-vs-no">
              <h3>
                <span className="lp-vs-ic">
                  <Icon name="x" size={18} />
                </span>
                Sin Turnea
              </h3>
              <ul>
                {WITHOUT.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </article>
            <article className="lp-vs lp-vs-yes">
              <h3>
                <span className="lp-vs-ic">
                  <Icon name="check" size={18} />
                </span>
                Con Turnea
              </h3>
              <ul>
                {WITH.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </article>
          </div>
        </div>
      </section>

      <section className="lp-section" id="como">
        <div className="container">
          <div className="lp-head center">
            <span className="eyebrow">Cómo funciona</span>
            <h2>Tu primer turno en 3 pasos</h2>
          </div>
          <ol className="lp-steps">
            {STEPS.map((s) => (
              <li key={s.n}>
                <span className="lp-step-n">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="lp-section lp-soft" id="funciones">
        <div className="container">
          <div className="lp-head center">
            <span className="eyebrow">Lo que incluye</span>
            <h2>Todo lo que necesitas para el día del evento</h2>
            <p>Las mismas funciones en todos los planes.</p>
          </div>
          <div className="lp-grid-3">
            {FEATURES.map((f) => (
              <article key={f.title} className="lp-card lp-feature">
                <span className="lp-feature-ic">
                  <Icon name={f.icon} size={22} />
                </span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section lp-persona-band" id="personas">
        <div className="container lp-split">
          <div>
            <span className="eyebrow eyebrow-dark">Para personas</span>
            <h2>Con Turnea, quedarte sin empleo no te deja sin trabajo.</h2>
            <p className="lead">Crea tu perfil una vez, sube tus documentos y recibe turnos cerca de ti. Sin costo y sin instalar nada.</p>
            <Link to="/registro/persona" className="btn btn-lg btn-dark">
              Crear mi perfil gratis
            </Link>
          </div>
          <ul className="lp-person-list">
            {PERSON_POINTS.map((t) => (
              <li key={t}>
                <Icon name="check" size={20} />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="lp-section" id="universitarios">
        <div className="container">
          <div className="lp-student">
            <div>
              <span className="eyebrow">Para universitarios</span>
              <h2>¿Estudias? Gana ingresos extra sin descuidar tus clases.</h2>
              <p className="lead">
                Turnea es ideal para estudiantes universitarios: tomas turnos por horas cuando tienes tiempo libre y dejas de lado los que
                se cruzan con tus clases. Sin horarios fijos ni compromisos de meses.
              </p>
              <Link to="/registro/persona" className="btn btn-lg btn-persona">
                Crear mi perfil de estudiante
              </Link>
              <p className="small muted" style={{ marginTop: 12 }}>
                Debes ser mayor de edad. Registrarte es gratis.
              </p>
            </div>
            <div className="lp-student-list">
              {STUDENT_POINTS.map((p) => (
                <article key={p.title} className="lp-card">
                  <span className="lp-feature-ic lp-feature-ic-persona">
                    <Icon name={p.icon} size={22} />
                  </span>
                  <div>
                    <h3>{p.title}</h3>
                    <p>{p.text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="lp-section lp-soft">
        <div className="container center">
          <div className="lp-head center">
            <span className="eyebrow">Sectores</span>
            <h2>Para negocios con picos de demanda</h2>
            <p>No solo eventos: cualquier turno por horas que necesite gente cerca.</p>
          </div>
          <div className="lp-pills">
            {SECTORS.map((s) => (
              <span key={s}>{s}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section">
        <div className="container center lp-coverage">
          <span className="lp-feature-ic">
            <Icon name="pin" size={22} />
          </span>
          <h2>Funciona en cualquier ciudad de Colombia</h2>
          <p>
            Donde haya empresas publicando y personas registradas. Mientras más personas se registran en tu zona, más rápido se llenan los
            cupos.
          </p>
        </div>
      </section>

      <section className="lp-section" id="precios">
        <div className="container">
          <div className="lp-head center">
            <span className="eyebrow">Precios</span>
            <h2>Paga por eventos, no por persona</h2>
            <div className="lp-toggle" role="tablist" aria-label="Precios para">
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
                {PLANS.map((p) => (
                  <article key={p.name} className={`lp-plan ${p.hot ? 'hot' : ''}`}>
                    {p.hot && <span className="lp-plan-tag">Recomendado para agencias</span>}
                    <h3>{p.name}</h3>
                    <div className="lp-price">
                      {p.price} <small>/ mes</small>
                    </div>
                    <div className="lp-plan-ev">{p.events}</div>
                    <ul className="lp-checks">
                      <li>Todas las funciones</li>
                      <li>Cupos ilimitados</li>
                      <li>{p.support}</li>
                    </ul>
                    <Link to="/registro/empresa" className={`btn btn-block ${p.hot ? '' : 'btn-secondary'}`}>
                      {p.cta}
                    </Link>
                  </article>
                ))}
              </div>
              <p className="small muted center" style={{ marginTop: 16 }}>
                Precios en pesos colombianos. Más de 40 eventos al mes: precio a convenir.
              </p>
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

      <section className="lp-section lp-soft" id="preguntas">
        <div className="container lp-faq-wrap">
          <div className="lp-head center">
            <span className="eyebrow">Preguntas frecuentes</span>
            <h2>Lo que nos preguntan antes de empezar</h2>
          </div>
          <div className="lp-faq">
            {FAQS.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section">
        <div className="container">
          <div className="lp-cta">
            <div>
              <h2>¿Tienes un evento este mes?</h2>
              <p>Publícalo gratis y mira quién está cerca antes de pagar nada.</p>
            </div>
            <div className="row">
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
            <a href="#como">Cómo funciona</a>
            <a href="#funciones">Funciones</a>
            <a href="#precios">Precios</a>
            <a href="#preguntas">Preguntas</a>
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
    </div>
  );
}
