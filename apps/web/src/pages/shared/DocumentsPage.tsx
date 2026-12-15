import { useAuth } from '../../contexts/AuthContext';
import { DocumentsPanel } from '../../components/DocumentsPanel';
import { PageHead, StatusBadge } from '../../components/ui';

export function DocumentsPage() {
  const { user } = useAuth();
  const status = user?.person?.validationStatus ?? user?.company?.validationStatus;
  return (
    <div className="stack">
      <PageHead
        title="Documentos legales"
        subtitle={user?.role === 'EMPRESA' ? 'Necesarios para publicar turnos.' : 'Necesarios para aceptar turnos.'}
        actions={status && <StatusBadge status={status} />}
      />
      <div className="alert small">Tus archivos son privados: solo tú y el equipo de validación de Turnea pueden verlos, mediante enlaces temporales.</div>
      <DocumentsPanel />
    </div>
  );
}
