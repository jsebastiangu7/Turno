import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { billingService } from '../../services/billing.service';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { Button, ErrorState, Loading, Modal, PageHead, StatusBadge, Textarea } from '../../components/ui';
import { SignaturePad, type SignaturePadHandle } from '../../components/SignaturePad';
import { StarRating } from '../../components/StarRating';
import { formatDate, formatDateTime, formatMoney, formatTime } from '../../utils/format';
import { PAYMENT_LABEL, type Billing, type PaymentMethod } from '../../types/billing';

/**
 * Cierre de turno con cuenta de cobro (persona y empresa ven la misma cuenta, cada una con sus pasos):
 * persona firma → empresa elige medio de pago, ve el resumen, califica y cierra → persona confirma el pago
 * (o reporta que no lo recibió) y califica.
 */
export function BillingPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const isCompany = user?.role === 'EMPRESA';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['billing', id], queryFn: () => billingService.get(id) });
  const set = (b: Billing) => {
    qc.setQueryData(['billing', id], b);
    void qc.invalidateQueries({ queryKey: isCompany ? ['company-shift'] : ['my-assignments'] });
  };

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const b = q.data;
  const who = isCompany ? `${b.person.firstName} ${b.person.lastName}` : b.company.tradeName;

  return (
    <div className="stack" style={{ maxWidth: 760 }}>
      <PageHead
        title={`Cuenta de cobro No. ${String(b.number).padStart(6, '0')}`}
        subtitle={b.shift.title}
        actions={<StatusBadge status={b.status} />}
      />
      {isCompany ? <CompanySteps b={b} who={who} onChange={set} /> : <PersonSteps b={b} who={who} onChange={set} />}
    </div>
  );
}

/** Resumen del turno: datos, enlace al PDF, monto y medio de pago. */
function Summary({ b, who, isCompany }: { b: Billing; who: string; isCompany: boolean }) {
  const toast = useToast();
  const [opening, setOpening] = useState(false);
  const openPdf = async () => {
    // Se abre la pestaña antes de pedir el enlace para que el navegador no la bloquee
    const tab = window.open('', '_blank');
    setOpening(true);
    try {
      const { url } = await billingService.documentUrl(b.id);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (e) {
      tab?.close();
      toast(e instanceof Error ? e.message : 'No pudimos abrir la cuenta de cobro', 'error');
    } finally {
      setOpening(false);
    }
  };
  const place = [b.shift.locationName, b.shift.address, b.shift.city].filter(Boolean).join(', ');
  return (
    <section className="card stack">
      <h2>Resumen del turno</h2>
      <dl className="summary-list">
        <dt>{isCompany ? 'Persona' : 'Empresa'}</dt>
        <dd>{who}</dd>
        <dt>Turno</dt>
        <dd>{b.shift.title}</dd>
        <dt>Fecha</dt>
        <dd>
          {formatDate(b.shift.startsAt)}, {formatTime(b.shift.startsAt)} a {formatTime(b.shift.endsAt)}
        </dd>
        <dt>Lugar</dt>
        <dd>{place}</dd>
        {b.attendance.startedAt && (
          <>
            <dt>Asistencia</dt>
            <dd>
              Llegó {formatTime(b.attendance.startedAt)}
              {b.attendance.finishedAt ? ` · salió ${formatTime(b.attendance.finishedAt)}` : ''}
            </dd>
          </>
        )}
        <dt>Monto a pagar</dt>
        <dd>
          <span className="amount-big">{formatMoney(b.amount)}</span>
          {b.rateUnit === 'POR_HORA' && (
            <div className="small muted">
              {formatMoney(b.agreedAmount)} por hora × {b.hours.toLocaleString('es-CO')} h
            </div>
          )}
        </dd>
        {b.paymentMethod && (
          <>
            <dt>Medio de pago</dt>
            <dd>{PAYMENT_LABEL[b.paymentMethod]}</dd>
          </>
        )}
        <dt>Cuenta de cobro</dt>
        <dd>
          {b.hasDocument ? (
            <button type="button" className="link-button" onClick={openPdf} disabled={opening} style={{ padding: 0, border: 0, background: 'none', color: 'var(--action)', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>
              {opening ? 'Abriendo…' : 'Ver cuenta de cobro (PDF)'}
            </button>
          ) : (
            <span className="muted">Pendiente de firma</span>
          )}
        </dd>
      </dl>
    </section>
  );
}

/** Calificación con estrellas y reseña. */
function RatingModule({ b, onChange, who }: { b: Billing; onChange: (b: Billing) => void; who: string }) {
  const toast = useToast();
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const rate = useMutation({
    mutationFn: () => billingService.rate(b.id, score, comment.trim() || undefined),
    onSuccess: (r) => {
      onChange(r);
      toast('¡Gracias por tu calificación!', 'success');
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  if (b.myRating) {
    return (
      <section className="card stack">
        <h2>Tu calificación</h2>
        <StarRating value={b.myRating.score} readOnly size={26} />
        {b.myRating.comment && <p className="small">“{b.myRating.comment}”</p>}
      </section>
    );
  }
  if (!b.actions.rate) return null;
  return (
    <section className="card stack">
      <h2>Califica a {who}</h2>
      <StarRating value={score} onChange={setScore} />
      <Textarea label="Reseña (opcional)" rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="¿Cómo fue la experiencia?" />
      <p className="small muted">La reseña se publica después de una revisión del equipo de Turnea.</p>
      <div>
        <Button onClick={() => rate.mutate()} loading={rate.isPending} disabled={score === 0}>
          Enviar calificación
        </Button>
      </div>
    </section>
  );
}

// ───────────────────────── Empresa ─────────────────────────

function CompanySteps({ b, who, onChange }: { b: Billing; who: string; onChange: (b: Billing) => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [changing, setChanging] = useState(false);
  const choose = useMutation({
    mutationFn: (m: PaymentMethod) => billingService.choosePayment(b.id, m),
    onSuccess: (r) => {
      onChange(r);
      setChanging(false);
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const close = useMutation({
    mutationFn: () => billingService.close(b.id),
    onSuccess: (r) => {
      onChange(r);
      toast(`Listo. Le pediremos a ${b.person.firstName} que confirme el pago.`, 'success');
      navigate(`/empresa/turnos/${b.shift.id}`);
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  if (b.status === 'PENDIENTE_FIRMA') {
    return (
      <>
        <div className="alert alert-info">
          Esperando la firma de {who}. Te avisaremos cuando firme la cuenta de cobro para que elijas cómo pagarle.
        </div>
        <Summary b={b} who={who} isCompany />
      </>
    );
  }

  if (b.status === 'FIRMADA' && (!b.paymentMethod || changing)) {
    return (
      <>
        <div className="alert alert-success">
          {who} firmó su cuenta de cobro por <strong>{formatMoney(b.amount)}</strong>.
        </div>
        <section className="card stack">
          <h2>¿Cómo harás el pago?</h2>
          <div className="pay-options">
            {(
              [
                ['TRANSFERENCIA', 'Transferencia', 'Pago a la cuenta bancaria o billetera de la persona.'],
                ['EFECTIVO', 'Efectivo', 'Pago en mano al terminar el turno.'],
              ] as [PaymentMethod, string, string][]
            ).map(([m, label, hint]) => (
              <button key={m} type="button" className="pay-option" aria-pressed={b.paymentMethod === m} disabled={choose.isPending} onClick={() => choose.mutate(m)}>
                <strong>{m === 'TRANSFERENCIA' ? '🏦' : '💵'} {label}</strong>
                <span className="small muted">{hint}</span>
              </button>
            ))}
          </div>
        </section>
      </>
    );
  }

  if (b.status === 'FIRMADA') {
    // Medio de pago elegido: resumen + calificación + cerrar
    return (
      <>
        <Summary b={b} who={who} isCompany />
        <div>
          <Button variant="ghost" size="sm" onClick={() => setChanging(true)}>
            Cambiar medio de pago
          </Button>
        </div>
        <RatingModule b={b} onChange={onChange} who={who} />
        <section className="card stack">
          <p className="small muted" style={{ margin: 0 }}>
            Al cerrar, le pediremos a {b.person.firstName} que confirme que recibió el pago de {formatMoney(b.amount)} por {PAYMENT_LABEL[b.paymentMethod!].toLowerCase()}.
          </p>
          <div>
            <Button onClick={() => close.mutate()} loading={close.isPending}>
              Cerrar
            </Button>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      {b.status === 'PAGO_INFORMADO' && <div className="alert alert-info">Pago informado ({formatDateTime(b.closedAt!)}). Esperando que {who} lo confirme.</div>}
      {b.status === 'PAGO_CONFIRMADO' && <div className="alert alert-success">{who} confirmó que recibió el pago.</div>}
      {b.status === 'PAGO_NO_RECIBIDO' && (
        <div className="alert alert-danger">
          {who} reportó el {formatDateTime(b.paymentDisputedAt!)} que <strong>no recibió el pago</strong>. Enviamos su solicitud de pago al correo registrado de tu empresa. Cuando le pagues, la persona podrá confirmarlo.
        </div>
      )}
      <Summary b={b} who={who} isCompany />
      <RatingModule b={b} onChange={onChange} who={who} />
      <div>
        <Link className="btn btn-secondary" to={`/empresa/turnos/${b.shift.id}`}>
          Volver al turno
        </Link>
      </div>
    </>
  );
}

// ───────────────────────── Persona ─────────────────────────

function PersonSteps({ b, who, onChange }: { b: Billing; who: string; onChange: (b: Billing) => void }) {
  const toast = useToast();
  const pad = useRef<SignaturePadHandle>(null);
  const [hasInk, setHasInk] = useState(false);
  const [unpaidStep, setUnpaidStep] = useState<0 | 1 | 2>(0);
  const method = b.paymentMethod ? PAYMENT_LABEL[b.paymentMethod].toLowerCase() : '';
  const [message, setMessage] = useState(
    `Hola, ${b.company.tradeName}. No he recibido el pago de ${formatMoney(b.amount)} por ${method} correspondiente al turno "${b.shift.title}" del ${formatDate(b.shift.startsAt)}. Por favor, realicen el pago lo antes posible.`,
  );

  const sign = useMutation({
    mutationFn: () => {
      const data = pad.current?.toDataUrl();
      if (!data) throw new Error('Dibuja tu firma antes de continuar');
      return billingService.sign(b.id, data);
    },
    onSuccess: (r) => {
      onChange(r);
      toast('Cuenta de cobro firmada y enviada a la empresa.', 'success');
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const confirm = useMutation({
    mutationFn: () => billingService.confirmPayment(b.id),
    onSuccess: onChange,
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const unpaid = useMutation({
    mutationFn: () => billingService.reportUnpaid(b.id, message.trim()),
    onSuccess: (r) => {
      setUnpaidStep(0);
      onChange(r);
      toast(r.emailSent === false ? 'Registramos tu reporte, pero el correo no salió. Intenta contactar a la empresa.' : `Enviamos tu solicitud de pago a ${b.company.tradeName}.`, r.emailSent === false ? 'error' : 'success');
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  if (b.status === 'PENDIENTE_FIRMA') {
    return (
      <>
        <section className="card stack">
          <h2>Firma tu cuenta de cobro</h2>
          <p style={{ margin: 0 }}>
            {who} confirmó el fin del turno. Al firmar se genera tu cuenta de cobro por <strong>{formatMoney(b.amount)}</strong> y se envía a la empresa para que te pague.
          </p>
          <SignaturePad ref={pad} onChange={setHasInk} />
          <div className="row">
            <Button onClick={() => sign.mutate()} loading={sign.isPending} disabled={!hasInk}>
              Firmar y generar cuenta de cobro
            </Button>
            <Button variant="ghost" onClick={() => pad.current?.clear()} disabled={!hasInk || sign.isPending}>
              Borrar
            </Button>
          </div>
          <p className="small muted" style={{ margin: 0 }}>
            Tu firma solo se usa en esta cuenta de cobro.
          </p>
        </section>
        <Summary b={b} who={who} isCompany={false} />
      </>
    );
  }

  return (
    <>
      {b.status === 'FIRMADA' && <div className="alert alert-info">Firmaste tu cuenta de cobro. {who} está definiendo cómo te pagará; te avisaremos.</div>}

      {b.status === 'PAGO_INFORMADO' && (
        <section className="card stack card-accent">
          <h2>¿Recibiste tu pago?</h2>
          <p style={{ margin: 0 }}>
            {who} informó que te pagó <strong>{formatMoney(b.amount)}</strong> por <strong>{method}</strong>.
          </p>
          <div className="row">
            <Button variant="success" onClick={() => confirm.mutate()} loading={confirm.isPending}>
              Sí, recibí el pago
            </Button>
            <Button variant="secondary" onClick={() => setUnpaidStep(1)}>
              No recibí el pago
            </Button>
          </div>
        </section>
      )}

      {b.status === 'PAGO_NO_RECIBIDO' && (
        <div className="alert alert-warning row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span>Enviaste una solicitud de pago a {who} ({formatDateTime(b.paymentDisputedAt!)}). Si ya te pagaron, confírmalo.</span>
          <Button size="sm" variant="success" onClick={() => confirm.mutate()} loading={confirm.isPending}>
            Ya recibí el pago
          </Button>
        </div>
      )}

      {b.status === 'PAGO_CONFIRMADO' && <div className="alert alert-success">Confirmaste que recibiste tu pago. ¡Gracias por trabajar con Turnea!</div>}

      <RatingModule b={b} onChange={onChange} who={who} />
      <Summary b={b} who={who} isCompany={false} />
      {b.myRating && (
        <div>
          <Link className="btn btn-secondary" to="/persona/mis-turnos">
            Ir a mis turnos
          </Link>
        </div>
      )}

      <Modal title="No recibí el pago" open={unpaidStep === 1} onClose={() => setUnpaidStep(0)}>
        <p style={{ margin: 0 }}>
          ¿Confirmas que <strong>no has recibido</strong> el pago de {formatMoney(b.amount)} por {method} de {who}?
        </p>
        <div className="row">
          <Button variant="danger" onClick={() => setUnpaidStep(2)}>
            Sí, no lo he recibido
          </Button>
          <Button variant="ghost" onClick={() => setUnpaidStep(0)}>
            Volver
          </Button>
        </div>
      </Modal>

      <Modal title="Solicitud de pago" open={unpaidStep === 2} onClose={() => setUnpaidStep(0)}>
        <p className="small muted" style={{ margin: 0 }}>
          Enviaremos esta solicitud al correo registrado por {who}, con tu nombre, teléfono y correo para que te responda.
        </p>
        <Textarea label="Mensaje" rows={5} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
        <Button onClick={() => unpaid.mutate()} loading={unpaid.isPending} disabled={message.trim().length < 10}>
          Enviar solicitud de pago
        </Button>
      </Modal>
    </>
  );
}
