import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { profileService } from '../services/profile.service';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { Button, EmptyState, ErrorState, Loading, StatusBadge } from './ui';
import { formatDateTime } from '../utils/format';
import type { MyDocumentRow } from '../types/domain';

function DocumentRow({ row }: { row: MyDocumentRow }) {
  const input = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const { reload } = useAuth();
  const toast = useToast();
  const upload = useMutation({
    mutationFn: (file: File) => profileService.uploadDocument(row.type.id, file),
    onSuccess: async () => {
      toast('Documento cargado. Quedó en revisión.', 'success');
      await qc.invalidateQueries({ queryKey: ['my-documents'] });
      await reload();
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const [opening, setOpening] = useState(false);
  const open = async () => {
    if (!row.current) return;
    setOpening(true);
    try {
      const { url } = await profileService.documentUrl(row.current.id);
      window.open(url, '_blank', 'noopener');
    } finally {
      setOpening(false);
    }
  };

  const status = row.current?.status;
  const canUpload = !row.current || status === 'RECHAZADO' || status === 'PENDIENTE';
  const maxMb = Math.round(row.type.maxSizeBytes / 1048576);

  return (
    <div className="card card-flat stack" style={{ ['--gap' as string]: '10px' }}>
      <div className="row-between">
        <div>
          <strong>{row.type.name}</strong> {row.type.isRequired ? <span className="badge badge-brand">Obligatorio</span> : <span className="badge">Opcional</span>}
          {row.type.description && <div className="small muted">{row.type.description}</div>}
        </div>
        {status ? <StatusBadge status={status} /> : <span className="badge badge-warning">Sin cargar</span>}
      </div>
      {row.current && (
        <div className="small muted">
          {row.current.originalName} · versión {row.current.version} · {formatDateTime(row.current.createdAt)}
        </div>
      )}
      {status === 'RECHAZADO' && (
        <div className="alert alert-danger small">
          <strong>Motivo del rechazo:</strong> {row.current?.rejectionReason}. Carga una nueva versión.
        </div>
      )}
      <div className="row">
        {canUpload && (
          <>
            <input
              ref={input}
              type="file"
              accept={row.type.allowedMime.join(',')}
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload.mutate(f);
                e.target.value = '';
              }}
            />
            <Button size="sm" onClick={() => input.current?.click()} loading={upload.isPending}>
              {row.current ? 'Reemplazar archivo' : 'Cargar archivo'}
            </Button>
            <span className="small muted">PDF, JPG o PNG · máx. {maxMb} MB</span>
          </>
        )}
        {row.current && (
          <Button size="sm" variant="ghost" onClick={open} loading={opening}>
            Ver archivo
          </Button>
        )}
      </div>
    </div>
  );
}

/** Documentos legales del usuario (persona o empresa) con su estado de revisión. */
export function DocumentsPanel() {
  const q = useQuery({ queryKey: ['my-documents'], queryFn: profileService.myDocuments });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <EmptyState title="No hay tipos de documento configurados" />;
  return (
    <div className="stack">
      {q.data.map((row) => (
        <DocumentRow key={row.type.id} row={row} />
      ))}
    </div>
  );
}
