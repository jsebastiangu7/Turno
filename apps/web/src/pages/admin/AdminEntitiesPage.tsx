import { useState } from 'react';
import { Link } from 'react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { adminService, type CompanyRow, type PersonRow } from '../../services/admin.service';
import type { Paginated } from '../../types/auth';
import { useDebounced } from '../../hooks/useDebounced';
import { EmptyState, ErrorState, Loading, PageHead, StatusBadge } from '../../components/ui';
import { Pagination } from '../../components/Pagination';
import type { ValidationStatus } from '../../types/auth';

const STATUSES: ValidationStatus[] = ['PENDIENTE_DOCUMENTACION', 'EN_REVISION', 'VALIDADO', 'RECHAZADO', 'SUSPENDIDO'];

/** Listado con búsqueda y filtros, compartido por empresas y personas. */
export function AdminEntitiesPage({ kind }: { kind: 'empresas' | 'personas' }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<ValidationStatus | ''>('');
  const [active, setActive] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const params = { q: dq || undefined, validationStatus: status, isActive: active || undefined, page, pageSize: 20 };
  const query = useQuery<Paginated<CompanyRow | PersonRow>>({
    queryKey: ['admin', kind, params],
    queryFn: () => (kind === 'empresas' ? adminService.companies(params) : adminService.persons(params)),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="stack">
      <PageHead title={kind === 'empresas' ? 'Empresas' : 'Personas'} />
      <div className="card card-flat grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))' }}>
        <input className="input" placeholder={kind === 'empresas' ? 'Buscar por nombre, NIT o correo' : 'Buscar por nombre, documento o correo'} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Buscar" />
        <select className="select" value={status} onChange={(e) => { setStatus(e.target.value as ValidationStatus | ''); setPage(1); }} aria-label="Estado de validación">
          <option value="">Todos los estados</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ').toLowerCase()}
            </option>
          ))}
        </select>
        <select className="select" value={active} onChange={(e) => { setActive(e.target.value); setPage(1); }} aria-label="Cuenta">
          <option value="">Activas e inactivas</option>
          <option value="true">Solo activas</option>
          <option value="false">Solo inactivas</option>
        </select>
      </div>
      {query.isLoading ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : !query.data?.items.length ? (
        <EmptyState title="Sin resultados" />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{kind === 'empresas' ? 'Empresa' : 'Persona'}</th>
                  <th>{kind === 'empresas' ? 'NIT' : 'Documento'}</th>
                  <th>Ciudad</th>
                  <th>Validación</th>
                  <th>Cuenta</th>
                  <th>Calificación</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((row) => {
                  const r = row as unknown as Record<string, unknown> & { id: string; city: string; validationStatus: string; ratingAvg: string; ratingCount: number; user: { email: string; isActive: boolean } };
                  const name = kind === 'empresas' ? (r.tradeName as string) : `${r.firstName} ${r.lastName}`;
                  const doc = kind === 'empresas' ? `${r.nit}-${r.verificationDigit}` : `${r.documentType} ${r.documentNumber}`;
                  return (
                    <tr key={r.id}>
                      <td data-label={kind === 'empresas' ? 'Empresa' : 'Persona'}>
                        <Link to={`/admin/${kind}/${r.id}`}>
                          <strong>{name}</strong>
                        </Link>
                        <div className="small muted">{r.user.email}</div>
                      </td>
                      <td data-label="Documento">{doc}</td>
                      <td data-label="Ciudad">{r.city}</td>
                      <td data-label="Validación">
                        <StatusBadge status={r.validationStatus} />
                      </td>
                      <td data-label="Cuenta">
                        <StatusBadge status={r.user.isActive ? 'ACTIVA' : 'INACTIVA'} />
                      </td>
                      <td data-label="Calificación">
                        {Number(r.ratingAvg).toFixed(1)} ({r.ratingCount})
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={20} total={query.data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
