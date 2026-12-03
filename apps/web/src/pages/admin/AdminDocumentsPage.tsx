import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '../../services/admin.service';
import { useToast } from '../../contexts/ToastContext';
import { Button, EmptyState, ErrorState, Loading, Modal, PageHead, Textarea } from '../../components/ui';
import { Pagination } from '../../components/Pagination';
import { formatDateTime } from '../../utils/format';

/** Ver (URL firmada temporal) y aprobar/rechazar un documento. */
export function ReviewButtons({ id, onDone, viewOnly }: { id: string; onDone?: () => void; viewOnly?: boolean }) {
  const toast = useToast();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const review = useMutation({
    mutationFn: (d: { decision: 'APROBADO' | 'RECHAZADO'; reason?: string }) => adminService.review(id, d.decision, d.reason),
    onSuccess: (_, v) => {
      toast(v.decision === 'APROBADO' ? 'Documento aprobado' : 'Documento rechazado', 'success');
      setRejecting(false);
      onDone?.();
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const view = async () => {
    try {
      const { url } = await adminService.documentUrl(id);
      window.open(url, '_blank', 'noopener');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  return (
    <div className="row">
      <Button size="sm" variant="secondary" onClick={view}>
        Ver archivo
      </Button>
      {!viewOnly && (
        <>
          <Button size="sm" variant="success" onClick={() => review.mutate({ decision: 'APROBADO' })} loading={review.isPending}>
            Aprobar
          </Button>
          <Button size="sm" variant="danger" onClick={() => setRejecting(true)}>
            Rechazar
          </Button>
        </>
      )}
      <Modal title="Rechazar documento" open={rejecting} onClose={() => setRejecting(false)}>
        <Textarea label="Motivo del rechazo (lo verá el usuario)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <Button variant="danger" disabled={!reason.trim()} onClick={() => review.mutate({ decision: 'RECHAZADO', reason })} loading={review.isPending}>
          Rechazar
        </Button>
      </Modal>
    </div>
  );
}

export function AdminDocumentsPage() {
  const [page, setPage] = useState(1);
  const [appliesTo, setAppliesTo] = useState('');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['review-queue', page, appliesTo], queryFn: () => adminService.reviewQueue({ page, appliesTo: appliesTo || undefined }) });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['review-queue'] });
    qc.invalidateQueries({ queryKey: ['admin-stats'] });
  };
  return (
    <div className="stack">
      <PageHead
        title="Documentos por revisar"
        subtitle="Los más antiguos primero"
        actions={
          <select className="select" value={appliesTo} onChange={(e) => { setAppliesTo(e.target.value); setPage(1); }} aria-label="Perfil">
            <option value="">Empresas y personas</option>
            <option value="EMPRESA">Empresas</option>
            <option value="PERSONA">Personas</option>
          </select>
        }
      />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.items.length ? (
        <EmptyState title="Todo al día">No hay documentos pendientes.</EmptyState>
      ) : (
        <>
          {q.data.items.map((d) => {
            const owner = d.owner.company
              ? { name: d.owner.company.tradeName, sub: `NIT ${d.owner.company.nit}`, to: `/admin/empresas/${d.owner.company.id}` }
              : { name: `${d.owner.person?.firstName} ${d.owner.person?.lastName}`, sub: `Doc. ${d.owner.person?.documentNumber}`, to: `/admin/personas/${d.owner.person?.id}` };
            return (
              <div key={d.id} className="card stack" style={{ ['--gap' as string]: '10px' }}>
                <div className="row-between">
                  <div>
                    <strong>{d.documentType.name}</strong> <span className="badge">v{d.version}</span>
                    <div className="small muted">
                      <Link to={owner.to}>{owner.name}</Link> · {owner.sub} · {formatDateTime(d.createdAt)}
                    </div>
                  </div>
                  <span className={`badge ${d.owner.role === 'EMPRESA' ? 'badge-info' : 'badge-warning'}`}>{d.owner.role === 'EMPRESA' ? 'Empresa' : 'Persona'}</span>
                </div>
                <ReviewButtons id={d.id} onDone={refresh} />
              </div>
            );
          })}
          <Pagination page={page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
