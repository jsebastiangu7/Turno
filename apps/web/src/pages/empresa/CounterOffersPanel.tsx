import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { shiftsService } from '../../services/shifts.service';
import { useToast } from '../../contexts/ToastContext';
import { Button, Modal, Textarea } from '../../components/ui';
import type { CompanyShiftDetail, PendingCounterOffer } from '../../types/shift';
import { SkillMatchLabel } from '../../components/ShiftBits';
import { formatDateTime, formatMoney } from '../../utils/format';

/** Contraofertas pendientes de un turno negociable: aceptar (ocupa un cupo) o rechazar. */
export function CounterOffersPanel({ shift, onChange }: { shift: CompanyShiftDetail; onChange: () => void }) {
  const toast = useToast();
  const [rejecting, setRejecting] = useState<PendingCounterOffer | null>(null);
  const [reason, setReason] = useState('');
  const onError = (e: Error) => {
    toast(e.message, 'error');
    onChange();
  };
  const accept = useMutation({
    mutationFn: (id: string) => shiftsService.acceptOffer(id),
    onSuccess: () => (toast('Contraoferta aceptada. La persona quedó confirmada.', 'success'), onChange()),
    onError,
  });
  const reject = useMutation({
    mutationFn: () => shiftsService.rejectOffer(rejecting!.id, reason || undefined),
    onSuccess: () => {
      toast('Contraoferta rechazada', 'success');
      setRejecting(null);
      setReason('');
      onChange();
    },
    onError,
  });
  const full = shift.availableSlots <= 0;

  return (
    <section className="card stack">
      <h2>Contraofertas pendientes ({shift.counterOffers.length})</h2>
      {shift.counterOffers.length === 0 ? (
        <p className="small muted">Cuando alguien proponga otro valor, lo verás aquí.</p>
      ) : (
        shift.counterOffers.map((c) => {
          const diff = c.proposedAmount - c.originalAmount;
          return (
            <div key={c.id} className="card card-flat row-between" style={{ alignItems: 'flex-start' }}>
              <div className="stack" style={{ gap: 2 }}>
                <strong>
                  {c.person.firstName} {c.person.lastName.charAt(0)}.{' '}
                  <span className="small muted">
                    {c.person.occupation ?? ''} {c.person.ratingCount ? `· ★ ${c.person.ratingAvg.toFixed(1)}` : '· Nueva'}
                  </span>
                </strong>
                <span>
                  Propone <strong>{formatMoney(c.proposedAmount)}</strong>{' '}
                  <span className={`small ${diff > 0 ? '' : 'muted'}`}>
                    ({diff > 0 ? '+' : ''}
                    {formatMoney(diff)} vs. publicado)
                  </span>
                </span>
                {c.person.skillMatch.matched.length + c.person.skillMatch.missing.length > 0 && (
                  <span>
                    Habilidades: <SkillMatchLabel m={c.person.skillMatch} />
                  </span>
                )}
                {c.person.dietaryNotes && <span className="small">⚠ Alimentación: {c.person.dietaryNotes}</span>}
                {c.message && <span className="small">“{c.message}”</span>}
                <span className="small muted">{formatDateTime(c.createdAt)}</span>
              </div>
              <div className="row">
                <Button size="sm" variant="success" disabled={full} loading={accept.isPending && accept.variables === c.id} onClick={() => accept.mutate(c.id)}>
                  Aceptar
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setRejecting(c)}>
                  Rechazar
                </Button>
              </div>
            </div>
          );
        })
      )}
      {full && shift.counterOffers.length > 0 && <p className="small muted">El turno está completo: amplía los cupos para aceptar más propuestas.</p>}
      <Modal title="Rechazar contraoferta" open={!!rejecting} onClose={() => setRejecting(null)}>
        <p className="small muted">La persona podrá aceptar el valor publicado si aún hay cupo.</p>
        <Textarea label="Motivo (opcional, se le envía)" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        <Button variant="danger" onClick={() => reject.mutate()} loading={reject.isPending}>
          Rechazar
        </Button>
      </Modal>
    </section>
  );
}
