import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '../../services/admin.service';
import { useToast } from '../../contexts/ToastContext';
import { Button, EmptyState, ErrorState, Loading, PageHead } from '../../components/ui';
import { Pagination } from '../../components/Pagination';
import { formatDateTime } from '../../utils/format';

/** Cola de comentarios. El puntaje ya cuenta en el promedio; aquí solo se decide si el texto se publica. */
export function AdminModerationPage() {
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['moderation', page], queryFn: () => adminService.moderation({ page }) });
  const decide = useMutation({
    mutationFn: (d: { id: string; action: 'approve' | 'reject' }) => adminService.moderate(d.id, d.action),
    onSuccess: (_, v) => {
      toast(v.action === 'approve' ? 'Comentario publicado' : 'Comentario oculto (el puntaje se mantiene)', 'success');
      qc.invalidateQueries({ queryKey: ['moderation'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  return (
    <div className="stack">
      <PageHead title="Moderación de comentarios" subtitle="Rechazar un comentario no modifica el puntaje." />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.items.length ? (
        <EmptyState title="Sin comentarios pendientes" />
      ) : (
        <>
          {q.data.items.map((c) => (
            <div key={c.id} className="card stack" style={{ ['--gap' as string]: '10px' }}>
              <div className="row-between small muted">
                <span>
                  {c.rating.direction === 'EMPRESA_A_PERSONA' ? 'Empresa → Persona' : 'Persona → Empresa'} · ★ {Number(c.rating.score).toFixed(1)}
                </span>
                <span>{formatDateTime(c.createdAt)}</span>
              </div>
              <p style={{ margin: 0 }}>“{c.body}”</p>
              <div className="row">
                <Button size="sm" variant="success" onClick={() => decide.mutate({ id: c.id, action: 'approve' })}>
                  Aprobar
                </Button>
                <Button size="sm" variant="danger" onClick={() => decide.mutate({ id: c.id, action: 'reject' })}>
                  Rechazar
                </Button>
              </div>
            </div>
          ))}
          <Pagination page={page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
