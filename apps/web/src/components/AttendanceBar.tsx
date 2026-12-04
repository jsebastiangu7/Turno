import { useMutation } from '@tanstack/react-query';
import { shiftsService } from '../services/shifts.service';
import { useToast } from '../contexts/ToastContext';
import { currentPosition, startsIn } from '../utils/shiftExtras';
import { formatTime } from '../utils/format';
import { Button } from './ui';
import { useNow } from '../hooks/useNow';

interface Props {
  assignment: { id: string; status: string; startedAt: string | null; finishedAt: string | null };
  shift: { startsAt: string; endsAt: string };
  checkInOpensAt: string;
  onChange: () => void;
}

/**
 * Inicio y fin del turno para la persona: aviso de cuánto falta, "Marcar llegada" y "Terminar turno".
 * La ubicación se pide al marcar (opcional): si no se comparte, igual se registra.
 */
export function AttendanceBar({ assignment: a, shift, checkInOpensAt, onChange }: Props) {
  const toast = useToast();
  const now = useNow();
  const opens = new Date(checkInOpensAt).getTime();
  const ended = now > new Date(shift.endsAt).getTime();

  const checkIn = useMutation({
    mutationFn: async () => shiftsService.checkIn(a.id, await currentPosition()),
    onSuccess: () => (toast('Llegada registrada. ¡Buen turno!', 'success'), onChange()),
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const checkOut = useMutation({
    mutationFn: async () => shiftsService.checkOut(a.id, await currentPosition()),
    onSuccess: () => (toast('Salida registrada. ¡Gracias!', 'success'), onChange()),
    onError: (e: Error) => toast(e.message, 'error'),
  });

  if (a.status === 'EN_CURSO') {
    return (
      <div className="alert alert-info row-between">
        <span>Llegada: {formatTime(a.startedAt!)} · Al terminar, registra tu salida.</span>
        <Button size="sm" onClick={() => checkOut.mutate()} loading={checkOut.isPending}>
          Terminar turno
        </Button>
      </div>
    );
  }
  if (a.status === 'FINALIZADA') {
    return <div className="alert alert-success">Turno terminado{a.finishedAt ? ` a las ${formatTime(a.finishedAt)}` : ''}. ¡Gracias!</div>;
  }
  if (a.status !== 'CONFIRMADA' || ended) return null;

  const until = startsIn(shift.startsAt, now);
  if (now < opens) {
    // Solo se muestra el aviso el mismo día (en las próximas 12 h)
    if (new Date(shift.startsAt).getTime() - now > 12 * 3_600_000) return null;
    return <div className="alert">Tu turno empieza {until}. Podrás marcar tu llegada desde las {formatTime(checkInOpensAt)}.</div>;
  }
  return (
    <div className="alert alert-warning row-between">
      <span>{until ? `Tu turno empieza ${until}.` : 'Tu turno ya empezó.'} Cuando llegues al lugar, márcalo aquí.</span>
      <Button size="sm" onClick={() => checkIn.mutate()} loading={checkIn.isPending}>
        Marcar llegada
      </Button>
    </div>
  );
}
