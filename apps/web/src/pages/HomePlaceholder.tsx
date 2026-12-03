import { useAuth } from '../contexts/AuthContext';
import { PageHead, StatusBadge } from '../components/ui';

/** Inicio provisional por perfil (Fase 1). Las fases siguientes lo reemplazan por paneles completos. */
export function HomePlaceholder({ title }: { title: string }) {
  const { user } = useAuth();
  const status = user?.person?.validationStatus ?? user?.company?.validationStatus;
  return (
    <div className="stack">
      <PageHead title={title} subtitle={user?.email} />
      <div className="card card-accent stack">
        <h2>Sesión activa</h2>
        <p className="muted">Tu rol es {user?.role}. Las funciones de este panel se habilitan por fases.</p>
        {status && <StatusBadge status={status} />}
      </div>
    </div>
  );
}
