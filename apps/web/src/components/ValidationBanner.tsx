import { Link } from 'react-router';
import type { ValidationStatus } from '../types/auth';

const COPY: Record<ValidationStatus, { tone: string; text: string } | null> = {
  PENDIENTE_DOCUMENTACION: { tone: 'warning', text: 'Carga tus documentos obligatorios para validar tu cuenta.' },
  EN_REVISION: { tone: '', text: 'Tus documentos están en revisión. Te avisaremos apenas terminemos.' },
  RECHAZADO: { tone: 'danger', text: 'Uno o más documentos fueron rechazados. Revisa el motivo y carga una nueva versión.' },
  SUSPENDIDO: { tone: 'danger', text: 'Tu cuenta está suspendida. Contacta a soporte.' },
  VALIDADO: null,
};

/** Aviso del estado de validación: las funciones clave se bloquean hasta estar VALIDADO. */
export function ValidationBanner({ status, docsPath }: { status?: ValidationStatus; docsPath: string }) {
  if (!status) return null;
  const c = COPY[status];
  if (!c) return null;
  return (
    <div className={`alert ${c.tone ? `alert-${c.tone}` : ''} row-between`} role="status">
      <span>{c.text}</span>
      {status !== 'SUSPENDIDO' && status !== 'EN_REVISION' && (
        <Link to={docsPath} className="btn btn-sm">
          Ir a documentos
        </Link>
      )}
    </div>
  );
}
