import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService } from '../../services/admin.service';
import { useToast } from '../../contexts/ToastContext';
import { Button, ErrorState, Loading, Modal, PageHead, StatusBadge, Textarea } from '../../components/ui';
import { formatDateTime } from '../../utils/format';
import { ReviewButtons } from './AdminDocumentsPage';

interface DocRow {
  id: string;
  originalName: string;
  status: string;
  rejectionReason?: string;
  version: number;
  isCurrent: boolean;
  createdAt: string;
  documentType: { name: string; isRequired: boolean };
  reviewedBy?: { email: string } | null;
}

/** Detalle administrativo de empresa o persona: datos, documentos, historial y acciones. */
export function AdminEntityDetailPage({ kind }: { kind: 'empresas' | 'personas' }) {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const apiKind = kind === 'empresas' ? 'companies' : 'persons';
  const q = useQuery({ queryKey: ['admin-detail', kind, id], queryFn: () => (kind === 'empresas' ? adminService.company(id) : adminService.person(id)) });
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reason, setReason] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-detail', kind, id] });

  const action = useMutation({
    mutationFn: async (a: 'activate' | 'deactivate' | 'suspend' | 'reinstate') => {
      const d = q.data as { user: { id: string } };
      if (a === 'activate' || a === 'deactivate') return adminService.setActive(d.user.id, a === 'activate');
      if (a === 'suspend') return adminService.suspend(apiKind, id, reason);
      return adminService.reinstate(apiKind, id);
    },
    onSuccess: () => {
      toast('Cambio aplicado', 'success');
      setSuspendOpen(false);
      setReason('');
      refresh();
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data as Record<string, unknown> & {
    validationStatus: string;
    user: { id: string; email: string; isActive: boolean };
    documents: DocRow[];
    history: { id: string; action: string; createdAt: string; user?: { email: string } | null }[];
    ratingAvg: string;
    ratingCount: number;
  };
  const title = kind === 'empresas' ? (d.tradeName as string) : `${d.firstName} ${d.lastName}`;
  const fields: [string, unknown][] =
    kind === 'empresas'
      ? [
          ['Razón social', d.legalName],
          ['NIT', `${d.nit}-${d.verificationDigit}`],
          ['Tipo', d.companyType],
          ['Actividad', d.economicActivity],
          ['Sector', (d.sector as { name: string })?.name],
          ['Dirección', `${d.address}, ${d.city}`],
          ['Teléfono', d.phone],
          ['Correo corporativo', d.corporateEmail],
          ['Sitio web', d.website],
          ['Representante legal', (d.legalRepresentative as { fullName: string; documentNumber: string } | null)?.fullName],
          ['Contacto', `${d.contactName} · ${d.contactPhone}`],
        ]
      : [
          ['Documento', `${d.documentType} ${d.documentNumber}`],
          ['Nacimiento', (d.birthDate as string)?.slice(0, 10)],
          ['Celular', d.phone],
          ['Ciudad', d.city],
          ['Dirección', d.address],
          ['Ocupación', d.occupation],
          ['Habilidades', (d.skills as string[])?.join(', ')],
          ['Sectores', (d.sectors as { name: string }[])?.map((s) => s.name).join(', ')],
        ];

  return (
    <div className="stack">
      <Link to={`/admin/${kind}`} className="small">
        ← Volver
      </Link>
      <PageHead
        title={title}
        subtitle={d.user.email}
        actions={
          <>
            <StatusBadge status={d.validationStatus} />
            <StatusBadge status={d.user.isActive ? 'ACTIVA' : 'INACTIVA'} />
          </>
        }
      />
      <div className="card row">
        {d.user.isActive ? (
          <Button variant="secondary" size="sm" onClick={() => action.mutate('deactivate')} loading={action.isPending}>
            Desactivar cuenta
          </Button>
        ) : (
          <Button size="sm" onClick={() => action.mutate('activate')} loading={action.isPending}>
            Activar cuenta
          </Button>
        )}
        {d.validationStatus === 'SUSPENDIDO' ? (
          <Button size="sm" variant="success" onClick={() => action.mutate('reinstate')}>
            Levantar suspensión
          </Button>
        ) : (
          <Button size="sm" variant="danger" onClick={() => setSuspendOpen(true)}>
            Suspender
          </Button>
        )}
        <span className="small muted">
          Calificación: {Number(d.ratingAvg).toFixed(1)} ({d.ratingCount})
        </span>
      </div>
      <div className="grid-2">
        <div className="card stack">
          <h2>Datos</h2>
          <dl className="stack" style={{ ['--gap' as string]: '8px', margin: 0 }}>
            {fields.map(([k, v]) => (
              <div key={k} className="row-between small">
                <dt className="muted">{k}</dt>
                <dd style={{ margin: 0, textAlign: 'right' }}>{(v as string) || '—'}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="card stack">
          <h2>Documentos</h2>
          {d.documents.length === 0 && <p className="muted small">Sin documentos cargados.</p>}
          {d.documents.map((doc) => (
            <div key={doc.id} className="stack" style={{ ['--gap' as string]: '6px', opacity: doc.isCurrent ? 1 : 0.6, borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
              <div className="row-between">
                <strong className="small">
                  {doc.documentType.name} v{doc.version} {!doc.isCurrent && '(histórico)'}
                </strong>
                <StatusBadge status={doc.status} />
              </div>
              {doc.rejectionReason && <span className="small muted">Motivo: {doc.rejectionReason}</span>}
              {doc.isCurrent && doc.status === 'PENDIENTE' ? <ReviewButtons id={doc.id} onDone={refresh} /> : <ReviewButtons id={doc.id} viewOnly />}
            </div>
          ))}
        </div>
      </div>
      <div className="card stack">
        <h2>Historial</h2>
        {d.history.map((h) => (
          <div key={h.id} className="row-between small" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 6 }}>
            <span>
              <strong>{h.action.replace(/_/g, ' ').toLowerCase()}</strong> {h.user?.email && <span className="muted">· {h.user.email}</span>}
            </span>
            <span className="muted">{formatDateTime(h.createdAt)}</span>
          </div>
        ))}
      </div>
      <Modal title="Suspender" open={suspendOpen} onClose={() => setSuspendOpen(false)}>
        <Textarea label="Motivo (se notifica al usuario)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <Button variant="danger" disabled={reason.trim().length < 3} onClick={() => action.mutate('suspend')} loading={action.isPending}>
          Confirmar suspensión
        </Button>
      </Modal>
    </div>
  );
}
