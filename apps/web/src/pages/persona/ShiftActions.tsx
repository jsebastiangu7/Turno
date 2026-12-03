import { Link } from 'react-router';
import type { PersonShiftDetail } from '../../types/shift';

/** Acciones de la persona sobre un turno (aceptar / contraofertar llegan en la Fase 4). */
export function ShiftActions({ shift }: { shift: PersonShiftDetail; onChange: () => void }) {
  if (!shift.canAccept) {
    return (
      <div className="alert alert-warning row-between">
        <span>Para aceptar turnos tu cuenta debe estar validada.</span>
        <Link to="/persona/documentos" className="btn btn-sm">
          Ir a documentos
        </Link>
      </div>
    );
  }
  return null;
}
