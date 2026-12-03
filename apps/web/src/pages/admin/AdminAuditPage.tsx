import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { adminService } from '../../services/admin.service';
import { useDebounced } from '../../hooks/useDebounced';
import { EmptyState, ErrorState, Loading, PageHead } from '../../components/ui';
import { Pagination } from '../../components/Pagination';
import { formatDateTime } from '../../utils/format';

export function AdminAuditPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const da = useDebounced(action.trim().toUpperCase());
  const q = useQuery({ queryKey: ['audit', page, da], queryFn: () => adminService.audit({ page, action: da || undefined }), placeholderData: keepPreviousData });
  return (
    <div className="stack">
      <PageHead title="Auditoría" subtitle="Acciones críticas registradas" />
      <input className="input" placeholder="Filtrar por acción exacta (ej. DOCUMENT_APPROVED)" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label="Acción" />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} />
      ) : !q.data?.items.length ? (
        <EmptyState title="Sin registros" />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Acción</th>
                  <th>Entidad</th>
                  <th>Usuario</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {q.data.items.map((a) => (
                  <tr key={a.id}>
                    <td data-label="Fecha">{formatDateTime(a.createdAt)}</td>
                    <td data-label="Acción">
                      <code>{a.action}</code>
                    </td>
                    <td data-label="Entidad">{a.entity}</td>
                    <td data-label="Usuario">{a.user?.email ?? '—'}</td>
                    <td data-label="IP">{a.ip ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
