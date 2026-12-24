import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import type { FeedShift, Shift, SkillMatch } from '../types/shift';
import { Icon } from './Icon';
import { dateParts, formatDate, formatDistance, formatMoney, formatTime, hoursBetween } from '../utils/format';

/** Dato del turno con su ícono: horario, lugar, pago… */
export function Info({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <span className="info">
      <Icon name={icon} size={18} />
      <span>{children}</span>
    </span>
  );
}

/** Hoja de calendario con el día del turno. La fecha completa va en el horario, por eso es decorativa. */
export function DateTile({ iso }: { iso: string }) {
  const { weekday, day, month } = dateParts(iso);
  return (
    <span className="date-tile" aria-hidden="true">
      <small>{weekday}</small>
      <b>{day}</b>
      <small>{month}</small>
    </span>
  );
}

/** Hasta este número cada cupo se dibuja como un segmento; con más, es una barra continua. */
const MAX_SEGMENTS = 16;

/** Barra de cupos: confirmados sobre requeridos. */
export function SlotsBar({ filled, required }: { filled: number; required: number }) {
  const pct = required ? Math.min(100, Math.round((filled / required) * 100)) : 0;
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="slots-bar" role="progressbar" aria-valuemin={0} aria-valuemax={required} aria-valuenow={filled} aria-label="Cupos confirmados">
        {required <= MAX_SEGMENTS ? (
          Array.from({ length: required }, (_, i) => <i key={i} className={i < filled ? 'on' : ''} style={{ '--i': i } as CSSProperties} />)
        ) : (
          <span style={{ width: `${pct}%` }} />
        )}
      </div>
      <span className="small muted">
        {filled} de {required} confirmados · {Math.max(required - filled, 0)} disponibles
      </span>
    </div>
  );
}

export function payLabel(s: Pick<Shift, 'amount' | 'rateUnit' | 'paymentType'>) {
  const unit = s.rateUnit === 'POR_HORA' ? ' / hora' : ' / turno';
  return `${formatMoney(s.amount)}${unit}${s.paymentType === 'NEGOCIABLE' ? ' · negociable' : ''}`;
}

export function whenLabel(s: Pick<Shift, 'startsAt' | 'endsAt'>) {
  const h = hoursBetween(s.startsAt, s.endsAt);
  return `${formatDate(s.startsAt)} · ${formatTime(s.startsAt)} – ${formatTime(s.endsAt)} (${Number.isInteger(h) ? h : h.toFixed(1)} h)`;
}

/** Tarjeta del feed de la persona: distancia, fecha, horario, sector, valor, cupos y requisitos. */
export function ShiftCard({ shift, to }: { shift: FeedShift; to: string }) {
  return (
    <Link to={to} className="card shift-item shift-link">
      <div className="shift-head">
        <DateTile iso={shift.startsAt} />
        <h3>{shift.title}</h3>
        <span className={`badge ${shift.availableSlots > 0 ? 'badge-info' : 'badge-success'}`}>
          {shift.availableSlots === 0 ? 'Cupo completo' : `${shift.availableSlots} ${shift.availableSlots === 1 ? 'cupo disponible' : 'cupos disponibles'}`}
        </span>
        <span className="small muted">
          {shift.company.tradeName}
          {shift.company.ratingCount > 0 && ` · ★ ${shift.company.ratingAvg.toFixed(1)}`}
        </span>
      </div>
      <div className="shift-info">
        <Info icon="pin">{formatDistance(shift.distanceKm)} · {shift.city}{shift.outsideMaxRadius ? ' · fuera de tu zona' : ''}</Info>
        <Info icon="clock">{whenLabel(shift)}</Info>
        <Info icon="cash">{payLabel(shift)}</Info>
        {shift.requirements.length > 0 && <span className="muted">Requisitos: {shift.requirements.join(' · ')}</span>}
      </div>
      <div className="shift-side shift-tags">
        <span className="badge">{shift.sector.name}</span>
        {shift.pendingCounterOffer && <span className="badge badge-warning">Propuesta pendiente</span>}
        {shift.missingSkills.length > 0 && (
          <span className="badge badge-warning">
            Tienes {shift.requiredSkills.length - shift.missingSkills.length}/{shift.requiredSkills.length} habilidades
          </span>
        )}
      </div>
    </Link>
  );
}

/** "67 % · falta: Inglés" */
export function SkillMatchLabel({ m }: { m: SkillMatch }) {
  return (
    <span className="small">
      <span className={`badge ${m.pct === 100 ? 'badge-success' : m.pct >= 50 ? 'badge-warning' : 'badge-danger'}`}>{m.pct}%</span>
      {m.missing.length > 0 && <span className="muted"> falta: {m.missing.join(', ')}</span>}
    </span>
  );
}
