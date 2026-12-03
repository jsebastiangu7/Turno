import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { shiftsService } from '../../services/shifts.service';
import { useDebounced } from '../../hooks/useDebounced';
import { EmptyState, ErrorState, Loading, PageHead, Select, StatusBadge } from '../../components/ui';
import { Pagination } from '../../components/Pagination';
import { payLabel, whenLabel } from '../../components/ShiftBits';

const STATUSES = ['BORRADOR', 'PUBLICADO', 'ABIERTO', 'CUPO_COMPLETO', 'EN_CURSO', 'FINALIZADO', 'CANCELADO'];

export function AdminShiftsPage() {
  const [status, setStatus] = useState('');
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(text, 350);
  const list = useQuery({ queryKey: ['admin-shifts', status, q, page], queryFn: () => shiftsService.adminList({ status: status || undefined, q: q || undefined, page }) });

  return (
    <div className="stack">
      <PageHead title="Turnos" subtitle="Todos los turnos publicados en la plataforma." />
      <div className="card grid-2">
        <input className="input" placeholder="Buscar por título o empresa" value={text} onChange={(e) => (setText(e.target.value), setPage(1))} aria-label="Buscar" />
        <Select label="Estado" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))}>
          <option value="">Todos</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ').toLowerCase()}
            </option>
          ))}
        </Select>
      </div>
      {list.isLoading && <Loading />}
      {list.error && <ErrorState error={list.error} onRetry={() => list.refetch()} />}
      {list.data && list.data.items.length === 0 && <EmptyState title="No hay turnos" />}
      {list.data && list.data.items.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Turno</th>
                <th>Empresa</th>
                <th>Fecha</th>
                <th>Lugar</th>
                <th>Pago</th>
                <th>Cupos</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((s) => (
                <tr key={s.id}>
                  <td data-label="Turno">{s.title}</td>
                  <td data-label="Empresa">{s.company.tradeName}</td>
                  <td data-label="Fecha">{whenLabel(s)}</td>
                  <td data-label="Lugar">{s.city}</td>
                  <td data-label="Pago">{payLabel(s)}</td>
                  <td data-label="Cupos">
                    {s.filledSlots}/{s.requiredSlots}
                  </td>
                  <td data-label="Estado">
                    <StatusBadge status={s.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.data && <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPage} />}
    </div>
  );
}
