import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { shiftsService } from '../../services/shifts.service';
import { useAuth } from '../../contexts/AuthContext';
import { EmptyState, ErrorState, Loading, PageHead, StatusBadge } from '../../components/ui';
import { ValidationBanner } from '../../components/ValidationBanner';
import { Icon } from '../../components/Icon';
import { Pagination } from '../../components/Pagination';
import { ShiftList, ViewToggle, useListView } from '../../components/ShiftList';
import { DateTile, Info, SlotsBar, payLabel, whenLabel } from '../../components/ShiftBits';

const VIEWS = [
  { value: 'activos', label: 'Activos' },
  { value: 'borradores', label: 'Borradores' },
  { value: 'finalizados', label: 'Finalizados' },
];

/** Panel de empresa: personal requerido, confirmado y disponible, y turnos por estado. */
export function CompanyDashboardPage() {
  const { user } = useAuth();
  const [view, setView] = useState('activos');
  const [page, setPage] = useState(1);
  const [listView, setListView] = useListView();
  const q = useQuery({ queryKey: ['my-shifts', view, page], queryFn: () => shiftsService.mine(view, page) });
  const validated = user?.company?.validationStatus === 'VALIDADO';

  return (
    <div className="stack">
      <PageHead
        title="Panel de turnos"
        subtitle="Publica turnos con uno o varios cupos y sigue quién confirmó."
        actions={
          <Link to="/empresa/turnos/nuevo" className="btn">
            + Publicar turno
          </Link>
        }
      />
      <ValidationBanner status={user?.company?.validationStatus} docsPath="/empresa/documentos" />
      {!validated && <p className="small muted">Mientras validamos tu empresa puedes preparar turnos como borrador.</p>}

      {q.data && (
        <div className="stats-row">
          <Stat icon="briefcase" label="Turnos activos" value={q.data.summary.activeShifts} />
          <Stat icon="users" label="Personal requerido" value={q.data.summary.requiredSlots} />
          <Stat icon="check" label="Confirmados" value={q.data.summary.filledSlots} />
          <Stat icon="plus" label="Cupos disponibles" value={q.data.summary.availableSlots} />
          <Stat icon="chat" label="Contraofertas por responder" value={q.data.summary.pendingCounterOffers} highlight={q.data.summary.pendingCounterOffers > 0} />
        </div>
      )}

      <div className="row-between">
        <div className="chips" role="tablist" aria-label="Filtrar turnos">
          {VIEWS.map((v) => (
            <button
              key={v.value}
              role="tab"
              className="chip"
              aria-pressed={view === v.value}
              aria-selected={view === v.value}
              onClick={() => {
                setView(v.value);
                setPage(1);
              }}
            >
              {v.label}
            </button>
          ))}
        </div>
        <ViewToggle view={listView} onChange={setListView} />
      </div>

      {q.isLoading && <Loading />}
      {q.error && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.data && q.data.items.length === 0 && (
        <EmptyState
          title={view === 'activos' ? 'No tienes turnos activos' : 'Nada por aquí'}
          action={
            view !== 'finalizados' && (
              <Link to="/empresa/turnos/nuevo" className="btn">
                Publicar mi primer turno
              </Link>
            )
          }
        >
          {view === 'activos' && 'Publica un turno y las personas cercanas lo verán de inmediato.'}
        </EmptyState>
      )}
      {q.data && q.data.items.length > 0 && (
        <ShiftList view={listView}>
          {q.data.items.map((s) => (
            <Link key={s.id} to={`/empresa/turnos/${s.id}`} className="card shift-item shift-link">
              <div className="shift-head">
                <DateTile iso={s.startsAt} />
                <h3>{s.title}</h3>
                <StatusBadge status={s.status} />
              </div>
              <div className="shift-info">
                <Info icon="clock">{whenLabel(s)}</Info>
                <Info icon="pin">{s.locationName ? `${s.locationName} · ` : ''}{s.city}</Info>
                <Info icon="cash">{payLabel(s)}</Info>
              </div>
              <div className="shift-side">
                <SlotsBar filled={s.filledSlots} required={s.requiredSlots} />
                {s.pendingCounterOffers > 0 && <span className="badge badge-warning">{s.pendingCounterOffers} contraoferta(s) por responder</span>}
              </div>
            </Link>
          ))}
        </ShiftList>
      )}
      {q.data && <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />}
    </div>
  );
}

function Stat({ icon, label, value, highlight }: { icon: string; label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`card stat stat-card ${highlight ? 'stat-hot' : ''}`}>
      <span className="stat-ic">
        <Icon name={icon} size={20} />
      </span>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}
