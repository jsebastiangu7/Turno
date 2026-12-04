import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { shiftsService } from '../../services/shifts.service';
import { useToast } from '../../contexts/ToastContext';
import { ApiError } from '../../api/client';
import { Button, Input, Modal, StatusBadge, Textarea } from '../../components/ui';
import type { PersonShiftDetail } from '../../types/shift';
import { formatMoney } from '../../utils/format';
import { payLabel, whenLabel } from '../../components/ShiftBits';
import { AttendanceBar } from '../../components/AttendanceBar';
import { useNow } from '../../hooks/useNow';

/**
 * Acciones de la persona: aceptar al valor publicado, proponer otro valor (turnos negociables),
 * retirar la propuesta o cancelar su participación. El backend decide de forma atómica quién
 * obtiene el último cupo; aquí solo se informa el resultado.
 */
export function ShiftActions({ shift, onChange }: { shift: PersonShiftDetail; onChange: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [amount, setAmount] = useState<number | ''>('');
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');
  const now = useNow();

  const done = () => {
    onChange();
    qc.invalidateQueries({ queryKey: ['nearby'] });
    qc.invalidateQueries({ queryKey: ['search-shifts'] });
    qc.invalidateQueries({ queryKey: ['my-assignments'] });
    qc.invalidateQueries({ queryKey: ['my-offers'] });
  };
  const onError = (e: Error) => {
    toast(e.message, 'error');
    // Si perdió la carrera por el cupo, refrescamos para mostrar el estado real
    if (e instanceof ApiError && e.status === 409) done();
  };

  const accept = useMutation({
    mutationFn: () => shiftsService.accept(shift.id),
    onSuccess: () => {
      setConfirmOpen(false);
      toast('¡Listo! Quedaste confirmado en este turno.', 'success');
      done();
    },
    onError: (e: Error) => {
      setConfirmOpen(false);
      onError(e);
    },
  });
  const offer = useMutation({
    mutationFn: () => shiftsService.counterOffer(shift.id, Number(amount), message || undefined),
    onSuccess: () => {
      setOfferOpen(false);
      toast('Propuesta enviada. Te avisaremos cuando la empresa responda.', 'success');
      done();
    },
    onError,
  });
  const withdraw = useMutation({ mutationFn: () => shiftsService.withdrawOffer(shift.myCounterOffer!.id), onSuccess: () => (toast('Propuesta retirada', 'success'), done()), onError });
  const cancel = useMutation({
    mutationFn: () => shiftsService.cancelAssignment(shift.myAssignment!.id, reason || undefined),
    onSuccess: () => {
      setCancelOpen(false);
      toast('Cancelaste tu participación. El cupo quedó libre para otra persona.', 'success');
      done();
    },
    onError,
  });

  const a = shift.myAssignment;
  const o = shift.myCounterOffer;
  const open = (shift.status === 'PUBLICADO' || shift.status === 'ABIERTO') && shift.availableSlots > 0;
  const negotiable = shift.paymentType === 'NEGOCIABLE';

  // Ya asignado
  if (a && a.status !== 'CANCELADA') {
    return (
      <section className="card card-accent stack">
        <div className="row-between">
          <h2>{a.status === 'NO_ASISTIO' ? 'Inasistencia registrada' : a.status === 'FINALIZADA' ? 'Turno terminado' : 'Estás confirmado'}</h2>
          <StatusBadge status={a.status} />
        </div>
        <p className="small">
          Valor pactado: <strong>{formatMoney(a.agreedAmount)}</strong>.{a.status === 'CONFIRMADA' && ' Preséntate puntual en la dirección indicada.'}
        </p>
        <AttendanceBar assignment={a} shift={shift} checkInOpensAt={shift.checkInOpensAt} onChange={done} />
        {a.status === 'CONFIRMADA' && new Date(shift.startsAt).getTime() > now && (
          <Button variant="secondary" onClick={() => setCancelOpen(true)}>
            No puedo asistir
          </Button>
        )}
        <Modal title="Cancelar mi participación" open={cancelOpen} onClose={() => setCancelOpen(false)}>
          <p>La empresa cuenta contigo. Cancelar con poca anticipación puede afectar tu reputación. Si cambias de opinión, podrás volver a tomarlo unos segundos después, siempre que siga habiendo cupo.</p>
          <Textarea label="Motivo (opcional, lo verá la empresa)" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          <Button variant="danger" onClick={() => cancel.mutate()} loading={cancel.isPending}>
            Sí, cancelar
          </Button>
        </Modal>
      </section>
    );
  }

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
  if (!open) return <div className="alert">Este turno ya no tiene cupos disponibles.</div>;
  return (
    <section className="card stack">
      {shift.missingSkills.length > 0 && (
        <div className="small muted">
          La empresa busca también: {shift.missingSkills.join(', ')}. Puedes aceptar igual; si las tienes, agrégalas a tu perfil para que la empresa lo vea.
        </div>
      )}
      {a?.status === 'CANCELADA' && <div className="small muted">Cancelaste tu participación en este turno. Si aún hay cupo, puedes volver a tomarlo.</div>}
      {o?.status === 'PENDIENTE' ? (
        <div className="alert row-between">
          <span>
            Propusiste {formatMoney(o.proposedAmount)}. Esperando respuesta de la empresa.
          </span>
          <Button size="sm" variant="secondary" onClick={() => withdraw.mutate()} loading={withdraw.isPending}>
            Retirar propuesta
          </Button>
        </div>
      ) : (
        o && <div className="small muted">Tu última propuesta ({formatMoney(o.proposedAmount)}): <StatusBadge status={o.status} /></div>
      )}
      <div className="row">
        <Button onClick={() => setConfirmOpen(true)} block>
          Aceptar por {formatMoney(shift.amount)}
        </Button>
        {negotiable && o?.status !== 'PENDIENTE' && (
          <Button variant="secondary" onClick={() => (setAmount(shift.amount), setOfferOpen(true))} block>
            Proponer otro valor
          </Button>
        )}
      </div>
      <p className="small muted">
        Quedan {shift.availableSlots} {shift.availableSlots === 1 ? 'cupo' : 'cupos'}. El cupo es de quien confirme primero.
      </p>

      <Modal title="Confirmar turno" open={confirmOpen} onClose={() => setConfirmOpen(false)}>
        <p>
          <strong>{shift.title}</strong>
          <br />
          {whenLabel(shift)}
          <br />
          {payLabel(shift)}
        </p>
        <p className="small muted">Al confirmar te comprometes a asistir. Verás la dirección exacta y el contacto de la empresa.</p>
        <Button onClick={() => accept.mutate()} loading={accept.isPending} block>
          Confirmar
        </Button>
      </Modal>

      <Modal title="Proponer otro valor" open={offerOpen} onClose={() => setOfferOpen(false)}>
        <p className="small muted">Valor publicado: {formatMoney(shift.amount)}. La empresa puede aceptar o rechazar tu propuesta; si se llenan los cupos antes, se cierra.</p>
        <Input label="Tu propuesta (COP)" type="number" min={1000} step={1000} value={amount} onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))} />
        <Textarea label="Mensaje (opcional)" rows={3} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Ej. Tengo experiencia en eventos similares" />
        <Button onClick={() => offer.mutate()} loading={offer.isPending} disabled={!amount || Number(amount) < 1000 || Number(amount) === shift.amount}>
          Enviar propuesta
        </Button>
      </Modal>
    </section>
  );
}
