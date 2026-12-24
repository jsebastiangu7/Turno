import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { shiftsService } from '../../services/shifts.service';
import { ErrorState, Loading, PageHead, StatusBadge } from '../../components/ui';
import { Info, SlotsBar, payLabel, whenLabel } from '../../components/ShiftBits';
import { ShiftActions } from './ShiftActions';
import { formatDistance } from '../../utils/format';
import { uniformLabel } from '../../utils/shiftExtras';

export function PersonShiftDetailPage() {
  const { id = '' } = useParams();
  const q = useQuery({ queryKey: ['person-shift', id], queryFn: () => shiftsService.personDetail(id) });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const s = q.data;
  return (
    <div className="stack">
      <Link to="/persona" className="small">
        ← Volver
      </Link>
      <PageHead title={s.title} subtitle={`${s.company.tradeName}${s.company.ratingCount ? ` · ★ ${s.company.ratingAvg.toFixed(1)} (${s.company.ratingCount})` : ''}`} status={<StatusBadge status={s.status} />} />
      <div className="grid-2">
        <section className="card stack">
          <Info icon="clock">{whenLabel(s)}</Info>
          <Info icon="pin">
            {formatDistance(s.distanceKm)} · {s.locationName ? `${s.locationName}, ` : ''}
            {s.city}
          </Info>
          {s.address ? <div className="small">Dirección: {s.address}</div> : <div className="small muted">La dirección exacta se muestra cuando quedes confirmado.</div>}
          <Info icon="cash">{payLabel(s)}</Info>
          <div>
            <span className="badge">{s.sector.name}</span>
          </div>
          <SlotsBar filled={s.filledSlots} required={s.requiredSlots} />
        </section>
        <section className="card stack">
          <h2>Funciones</h2>
          <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{s.description}</p>
          {s.requirements.length > 0 && <div className="small">Requisitos: {s.requirements.join(' · ')}</div>}
          {s.requiredSkills.length > 0 && (
            <div className="small">
              Habilidades deseadas: {s.requiredSkills.join(', ')}
              {s.missingSkills.length > 0 && (
                <span className="badge badge-warning" style={{ marginLeft: 6 }}>
                  Tienes {s.requiredSkills.length - s.missingSkills.length} de {s.requiredSkills.length}
                </span>
              )}
            </div>
          )}
          {s.minAge && <div className="small">Edad mínima: {s.minAge} años</div>}
          {s.benefits.length > 0 && <div className="small">Beneficios: {s.benefits.map((b) => b.name).join(', ')}</div>}
          {s.uniformItems.length > 0 && (
            <div className="small">
              Dotación: {uniformLabel(s.uniformItems)} {s.uniformReturnable ? '(se devuelve al terminar)' : '(es tuya)'}.{' '}
              <Link to="/persona/perfil">Revisa tus tallas</Link>
            </div>
          )}
          {s.foodDetails && (
            <div className="small">
              Alimentación: {s.foodDetails}. <Link to="/persona/perfil">¿Alergias? Indícalas en tu perfil</Link>
            </div>
          )}
        </section>
      </div>
      <ShiftActions shift={s} onChange={() => q.refetch()} />
    </div>
  );
}
