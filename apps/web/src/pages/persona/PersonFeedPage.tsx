import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { shiftsService, type SearchParams } from '../../services/shifts.service';
import { catalogService } from '../../services/catalog.service';
import { useAuth } from '../../contexts/AuthContext';
import { useDebounced } from '../../hooks/useDebounced';
import { EmptyState, ErrorState, Loading, PageHead, Select } from '../../components/ui';
import { ValidationBanner } from '../../components/ValidationBanner';
import { Pagination } from '../../components/Pagination';
import { ShiftList, ViewToggle, useListView, type ListView } from '../../components/ShiftList';
import { ShiftCard } from '../../components/ShiftBits';

/** Inicio de la persona: "Turnos disponibles cerca de ti" y búsqueda con filtros. */
export function PersonFeedPage() {
  const { user } = useAuth();
  const [mode, setMode] = useState<'cerca' | 'buscar'>('cerca');
  const [view, setView] = useListView();
  return (
    <div className="stack">
      <PageHead title={`Hola, ${user?.person?.firstName ?? ''}`} subtitle="Porque trabajo sí hay." />
      <ValidationBanner status={user?.person?.validationStatus} docsPath="/persona/documentos" />
      <div className="row-between">
        <div className="chips" role="tablist">
          <button role="tab" className="chip" aria-pressed={mode === 'cerca'} aria-selected={mode === 'cerca'} onClick={() => setMode('cerca')}>
            Cerca de ti
          </button>
          <button role="tab" className="chip" aria-pressed={mode === 'buscar'} aria-selected={mode === 'buscar'} onClick={() => setMode('buscar')}>
            Buscar y filtrar
          </button>
        </div>
        <ViewToggle view={view} onChange={setView} />
      </div>
      {mode === 'cerca' ? <Nearby view={view} /> : <Search view={view} />}
    </div>
  );
}

function Nearby({ view }: { view: ListView }) {
  const q = useQuery({ queryKey: ['nearby'], queryFn: shiftsService.nearby });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const { items, radiusKm } = q.data;
  return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>Turnos disponibles cerca de ti</h2>
      {items.length > 0 && radiusKm !== null && (
        <p className="small muted">
          Mostrando turnos hasta {radiusKm} km{items.some((i) => i.outsideMaxRadius) ? ' y algunos más lejanos' : ''}, ordenados por lo que más te conviene.
        </p>
      )}
      {items.length === 0 ? (
        <EmptyState title="No hay turnos disponibles por ahora">
          Te avisaremos cuando se publiquen turnos. Mantén tu <Link to="/persona/perfil">perfil y ubicación</Link> al día para aparecer primero.
        </EmptyState>
      ) : (
        <ShiftList view={view}>
          {items.map((s) => (
            <ShiftCard key={s.id} shift={s} to={`/persona/turnos/${s.id}`} />
          ))}
        </ShiftList>
      )}
    </div>
  );
}

function Search({ view }: { view: ListView }) {
  const sectors = useQuery({ queryKey: ['sectors'], queryFn: catalogService.sectors });
  const [f, setF] = useState<SearchParams>({ sort: 'ranking', page: 1 });
  const [text, setText] = useState('');
  const debounced = useDebounced(text, 350);
  const params = { ...f, q: debounced || undefined, pageSize: 20 };
  const q = useQuery({ queryKey: ['search-shifts', params], queryFn: () => shiftsService.search(params) });
  const set = (patch: Partial<SearchParams>) => setF((p) => ({ ...p, ...patch, page: 1 }));

  return (
    <div className="stack">
      <div className="card stack">
        <input className="input" placeholder="Buscar por cargo o palabra clave" value={text} onChange={(e) => setText(e.target.value)} aria-label="Buscar" />
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 170px), 1fr))' }}>
          <Select label="Sector" value={f.sectorId ?? ''} onChange={(e) => set({ sectorId: e.target.value || undefined })}>
            <option value="">Todos</option>
            {sectors.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select label="Pago" value={f.paymentType ?? ''} onChange={(e) => set({ paymentType: e.target.value || undefined })}>
            <option value="">Todos</option>
            <option value="FIJO">Fijo</option>
            <option value="NEGOCIABLE">Negociable</option>
          </Select>
          <Select label="Distancia" value={f.maxKm ?? ''} onChange={(e) => set({ maxKm: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">Cualquiera</option>
            <option value="3">Hasta 3 km</option>
            <option value="10">Hasta 10 km</option>
            <option value="20">Hasta 20 km</option>
            <option value="50">Hasta 50 km</option>
          </Select>
          <Select label="Ordenar por" value={f.sort} onChange={(e) => set({ sort: e.target.value })}>
            <option value="ranking">Recomendados</option>
            <option value="distancia">Más cerca</option>
            <option value="fecha">Más pronto</option>
            <option value="pago">Mejor pago</option>
          </Select>
        </div>
      </div>
      {q.isLoading && <Loading />}
      {q.error && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.data && q.data.items.length === 0 && <EmptyState title="Sin resultados">Prueba con otros filtros.</EmptyState>}
      {q.data && q.data.items.length > 0 && (
        <ShiftList view={view}>
          {q.data.items.map((s) => (
            <ShiftCard key={s.id} shift={s} to={`/persona/turnos/${s.id}`} />
          ))}
        </ShiftList>
      )}
      {q.data && <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={(page) => setF((p) => ({ ...p, page }))} />}
    </div>
  );
}
