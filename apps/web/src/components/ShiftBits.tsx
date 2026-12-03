import { Link } from 'react-router';
import type { FeedShift, Shift } from '../types/shift';
import { formatDate, formatDistance, formatMoney, formatTime, hoursBetween } from '../utils/format';
import { StatusBadge } from './ui';

/** Barra de cupos: confirmados sobre requeridos. */
export function SlotsBar({ filled, required }: { filled: number; required: number }) {
  const pct = required ? Math.min(100, Math.round((filled / required) * 100)) : 0;
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="slots-bar" role="progressbar" aria-valuemin={0} aria-valuemax={required} aria-valuenow={filled} aria-label="Cupos confirmados">
        <span style={{ width: `${pct}%` }} />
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
    <Link to={to} className="card stack shift-card" style={{ gap: 8, color: 'inherit', textDecoration: 'none' }}>
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <div>
          <h3 style={{ margin: 0 }}>{shift.title}</h3>
          <span className="small muted">
            {shift.company.tradeName}
            {shift.company.ratingCount > 0 && ` · ★ ${shift.company.ratingAvg.toFixed(1)}`}
          </span>
        </div>
        <strong style={{ whiteSpace: 'nowrap' }}>{formatMoney(shift.amount)}</strong>
      </div>
      <div className="small">📍 {formatDistance(shift.distanceKm)} · {shift.city}{shift.outsideMaxRadius ? ' · fuera de tu zona' : ''}</div>
      <div className="small">🕒 {whenLabel(shift)}</div>
      <div className="row" style={{ gap: 6 }}>
        <span className="badge">{shift.sector.name}</span>
        <span className="badge badge-info">
          {shift.availableSlots} {shift.availableSlots === 1 ? 'cupo' : 'cupos'}
        </span>
        {shift.paymentType === 'NEGOCIABLE' && <span className="badge badge-warning">Negociable</span>}
        {shift.pendingCounterOffer && <StatusBadge status="PENDIENTE" />}
        {!shift.meetsRequirements && <span className="badge badge-danger">No cumples requisitos</span>}
      </div>
      {shift.requirements.length > 0 && <div className="small muted">Requisitos: {shift.requirements.join(' · ')}</div>}
    </Link>
  );
}
