import { useContext, type ReactNode } from 'react';
import { PageEyebrowContext } from './pageEyebrow';

export function Loading({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div className="loading" role="status">
      <div className="spinner" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : 'No pudimos cargar la información.';
  return (
    <div className="alert alert-danger row-between" role="alert">
      <span>{msg}</span>
      {onRetry && (
        <button className="btn btn-sm btn-secondary" onClick={onRetry}>
          Reintentar
        </button>
      )}
    </div>
  );
}

export function PageHead({
  title,
  media,
  status,
  subtitle,
  actions,
  eyebrow,
}: {
  title: string;
  /** Foto o iniciales, a la izquierda del título. */
  media?: ReactNode;
  /** Estado del turno o del perfil: siempre va justo debajo del título. */
  status?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  const fromLayout = useContext(PageEyebrowContext);
  const label = eyebrow ?? fromLayout;
  return (
    <div className="page-head row-between">
      {media}
      <div className="page-head-text">
        {label && <span className="page-eyebrow">{label}</span>}
        <h1>{title}</h1>
        {status && <div className="page-status">{status}</div>}
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </div>
  );
}
