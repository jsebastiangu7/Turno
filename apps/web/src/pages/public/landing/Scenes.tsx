import type { CSSProperties, ReactNode } from 'react';
import { Icon } from '../../../components/Icon';

/** Escenas ilustrativas del producto: son dibujos con datos de ejemplo, por eso van como imagen. */

const delay = (i: number) => ({ '--i': i }) as CSSProperties;

export function HeroStage() {
  return (
    <div className="lp-stage" role="img" aria-label="Ejemplo: panel de una empresa con 6 de 8 cupos confirmados y celular de una persona con turnos cercanos">
      <div className="lp-window">
        <div className="lp-window-main">
          <small>Sáb · 2:00 p. m. a 8:00 p. m.</small>
          <strong>Activación de marca en centro comercial</strong>
          <span className="badge badge-success">Publicado</span>
          <div className="lp-seats">
            {Array.from({ length: 8 }, (_, i) => (
              <i key={i} className={i < 6 ? 'on' : ''} style={delay(i)} />
            ))}
          </div>
          <span className="lp-window-count">
            <b>6 de 8</b> cupos confirmados
          </span>
        </div>
        <ul className="lp-window-people">
          {[
            ['LG', 'Laura G.', '1,2 km', 'Confirmada'],
            ['AM', 'Andrés M.', '2,4 km', 'Confirmado'],
            ['VR', 'Valentina R.', '3,1 km', 'Contraoferta'],
            ['JC', 'Julián C.', '3,6 km', 'Confirmado'],
          ].map(([ini, name, km, st], i) => (
            <li key={name} style={delay(i)}>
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
      <div className="lp-phone">
        <div className="lp-phone-screen">
          <small>Cerca de ti</small>
          {[
            ['Mesero para evento', '0,8 km', '$ 120.000'],
            ['Logística en feria', '1,6 km', '$ 95.000'],
          ].map(([t, km, pay]) => (
            <div key={t} className="lp-phone-card">
              <b>{t}</b>
              <span>
                {km} · {pay}
              </span>
              <em>Aceptar turno</em>
            </div>
          ))}
        </div>
      </div>
      <div className="lp-toast">
        <Icon name="bell" size={18} />
        <span>
          <b>Andrés M. tomó un cupo</b>
          <small>Vive a 2,4 km del evento</small>
        </span>
      </div>
    </div>
  );
}

function SeatsScene() {
  return (
    <div className="sc-seats">
      {['LG', 'AM', 'VR', 'JC', 'DP', 'SM', 'NR', 'CT', 'MF', 'PO', 'EB', ''].map((ini, i) => (
        <span key={ini || 'libre'} className={ini ? 'taken' : ''} style={delay(i)}>
          {ini || <Icon name="plus" size={22} />}
        </span>
      ))}
    </div>
  );
}

function OfferScene() {
  return (
    <div className="sc-offer">
      <p style={delay(0)}>
        <small>Tu turno publicado</small>
        <b>$ 90.000</b>
      </p>
      <p className="mine" style={delay(3)}>
        <small>Valentina propone</small>
        <b>$ 105.000</b>
      </p>
      <p className="ok" style={delay(7)}>
        <Icon name="check" size={20} /> Aceptaste la propuesta
      </p>
    </div>
  );
}

function AttendanceScene() {
  return (
    <div className="sc-day">
      {[
        ['Laura G.', 4, 92, 'Llegó 1:52 p. m.'],
        ['Andrés M.', 8, 88, 'Llegó 1:58 p. m.'],
        ['Julián C.', 12, 84, 'Llegó 2:03 p. m.'],
      ].map(([name, from, width, label], i) => (
        <div key={name} style={delay(i * 2)}>
          <b>{name}</b>
          <span className="track">
            <i style={{ left: `${from}%`, width: `${width}%` }}>{label}</i>
          </span>
        </div>
      ))}
      <div className="hours">
        <span>2:00 p. m.</span>
        <span>5:00 p. m.</span>
        <span>8:00 p. m.</span>
      </div>
    </div>
  );
}

function InvoiceScene() {
  return (
    <div className="sc-invoice">
      <strong>Cuenta de cobro</strong>
      <dl>
        <dt>Turno</dt>
        <dd>Mesero, 6 horas</dd>
        <dt>Valor</dt>
        <dd>$ 120.000</dd>
      </dl>
      <svg viewBox="0 0 220 70" aria-hidden="true">
        <path pathLength={1} d="M12 48C30 8 44 8 40 40s-14 20-6 4 26-28 30-10-8 22 4 12 18-24 26-10-6 20 8 10 16-18 26-8 10 14 22 4 24-14 50-10" />
      </svg>
      <span className="line">Firma de la persona</span>
      <span className="stamp">Pago confirmado</span>
    </div>
  );
}

export const FEATURES: { id: string; icon: string; title: string; text: string; points: string[]; scene: ReactNode }[] = [
  {
    id: 'cupos',
    icon: 'users',
    title: 'Cupos sin sobreasignar',
    text: 'Pide 1 o 50 personas en una sola publicación. Cada cupo se ocupa una sola vez, aunque varias acepten al mismo tiempo.',
    points: ['Ves cuántos faltan en todo momento', 'Los candidatos más cercanos aparecen primero'],
    scene: <SeatsScene />,
  },
  {
    id: 'contraofertas',
    icon: 'chat',
    title: 'Contraofertas claras',
    text: 'En los turnos negociables la persona propone su tarifa. Tú aceptas o rechazas, y el valor pactado queda registrado.',
    points: ['Pago fijo o negociable, tú lo defines', 'Sin regateos por chat'],
    scene: <OfferScene />,
  },
  {
    id: 'asistencia',
    icon: 'clock',
    title: 'Asistencia en vivo',
    text: 'Aviso 60 minutos antes del inicio, llegada y salida registradas, e inasistencias marcadas en el historial.',
    points: ['La persona marca su llegada desde el celular', 'También puedes registrarla tú'],
    scene: <AttendanceScene />,
  },
  {
    id: 'cuenta-de-cobro',
    icon: 'file',
    title: 'Cuenta de cobro firmada',
    text: 'Al cerrar el turno la persona firma en pantalla y Turnea genera el PDF. Tú pagas directamente, por transferencia o en efectivo.',
    points: ['La persona confirma cuando recibe el pago', 'Turnea no descuenta comisión'],
    scene: <InvoiceScene />,
  },
];

const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
/** [día, fila inicial, filas, tipo] en una semana de 6 franjas */
const WEEK: [number, number, number, 'clase' | 'turno', string][] = [
  [1, 1, 2, 'clase', 'Cálculo'],
  [2, 2, 2, 'clase', 'Economía'],
  [3, 1, 2, 'clase', 'Cálculo'],
  [4, 2, 2, 'clase', 'Economía'],
  [5, 1, 1, 'clase', 'Taller'],
  [2, 5, 2, 'turno', '$ 80.000'],
  [5, 4, 3, 'turno', '$ 120.000'],
  [6, 2, 4, 'turno', '$ 150.000'],
];

export function WeekScene() {
  return (
    <div className="sc-week" role="img" aria-label="Ejemplo de semana: clases de lunes a viernes y turnos en los espacios libres">
      {DAYS.map((d, i) => (
        <b key={d} style={{ gridColumn: i + 1 }}>
          {d}
        </b>
      ))}
      {DAYS.map((d, i) => (
        <span key={d} className="col" style={{ gridColumn: i + 1 }} />
      ))}
      {WEEK.map(([day, row, span, kind, label], i) => (
        <span key={`${day}-${row}`} className={kind} style={{ ...delay(i), gridColumn: day, gridRow: `${row + 1} / span ${span}` }}>
          {label}
        </span>
      ))}
    </div>
  );
}
