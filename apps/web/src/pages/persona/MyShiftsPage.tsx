import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { shiftsService } from '../../services/shifts.service';
import { EmptyState, ErrorState, Loading, PageHead, StatusBadge } from '../../components/ui';
import { whenLabel } from '../../components/ShiftBits';
import { formatMoney } from '../../utils/format';

type View = 'proximos' | 'historial' | 'propuestas';

/** Mis turnos: confirmados próximos, historial y propuestas (contraofertas). */
export function MyShiftsPage() {
  const [view, setView] = useState<View>('proximos');
  return (
    <div className="stack">
      <PageHead title="Mis turnos" />
      <div className="chips" role="tablist">
        {(
          [
            ['proximos', 'Próximos'],
            ['propuestas', 'Mis propuestas'],
            ['historial', 'Historial'],
          ] as [View, string][]
        ).map(([v, l]) => (
          <button key={v} role="tab" className="chip" aria-pressed={view === v} aria-selected={view === v} onClick={() => setView(v)}>
            {l}
          </button>
        ))}
      </div>
      {view === 'propuestas' ? <Offers /> : <Assignments view={view} />}
    </div>
  );
}

function Assignments({ view }: { view: 'proximos' | 'historial' }) {
  const q = useQuery({ queryKey: ['my-assignments', view], queryFn: () => shiftsService.myAssignments(view) });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.data.length === 0)
    return (
      <EmptyState title={view === 'proximos' ? 'No tienes turnos confirmados' : 'Aún no hay historial'} action={<Link to="/persona" className="btn">Ver turnos cerca de ti</Link>} />
    );
  return (
    <div className="grid">
      {q.data.map((a) => (
        <Link key={a.id} to={`/persona/turnos/${a.shift.id}`} className="card stack" style={{ gap: 6, color: 'inherit', textDecoration: 'none' }}>
          <div className="row-between" style={{ alignItems: 'flex-start' }}>
            <h3 style={{ margin: 0 }}>{a.shift.title}</h3>
            <StatusBadge status={a.status} />
          </div>
          <span className="small muted">{a.shift.company.tradeName}</span>
          <span className="small">🕒 {whenLabel(a.shift)}</span>
          {a.shift.address && (
            <span className="small">
              📍 {a.shift.locationName ? `${a.shift.locationName} · ` : ''}
              {a.shift.address}, {a.shift.city}
            </span>
          )}
          <span className="small">💵 {formatMoney(a.agreedAmount)}{a.viaCounterOffer ? ' (contraoferta aceptada)' : ''}</span>
          {a.contact && (
            <span className="small">
              ☎ {a.contact.name}: {a.contact.phone}
            </span>
          )}
        </Link>
      ))}
    </div>
  );
}

function Offers() {
  const q = useQuery({ queryKey: ['my-offers'], queryFn: shiftsService.myOffers });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.data.length === 0) return <EmptyState title="No has hecho propuestas">En los turnos negociables puedes proponer otro valor.</EmptyState>;
  return (
    <div className="grid">
      {q.data.map((o) => (
        <Link key={o.id} to={`/persona/turnos/${o.shift.id}`} className="card stack" style={{ gap: 6, color: 'inherit', textDecoration: 'none' }}>
          <div className="row-between" style={{ alignItems: 'flex-start' }}>
            <h3 style={{ margin: 0 }}>{o.shift.title}</h3>
            <StatusBadge status={o.status} />
          </div>
          <span className="small muted">{o.shift.company.tradeName}</span>
          <span className="small">🕒 {whenLabel(o.shift)}</span>
          <span className="small">
            Propusiste {formatMoney(o.proposedAmount)} · publicado {formatMoney(o.originalAmount)}
          </span>
        </Link>
      ))}
    </div>
  );
}
