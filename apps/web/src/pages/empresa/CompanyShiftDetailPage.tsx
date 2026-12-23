import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shiftsService } from '../../services/shifts.service';
import { useToast } from '../../contexts/ToastContext';
import { Button, EmptyState, ErrorState, Input, Loading, Modal, PageHead, StatusBadge, Textarea } from '../../components/ui';
import { SkillMatchLabel, SlotsBar, payLabel, whenLabel } from '../../components/ShiftBits';
import { CounterOffersPanel } from './CounterOffersPanel';
import { formatDistance, formatMoney, formatTime } from '../../utils/format';
import { useNow } from '../../hooks/useNow';
import { sizesFor, startsIn, uniformLabel } from '../../utils/shiftExtras';
import type { ShiftAssignmentRow } from '../../types/shift';

const EDITABLE = ['BORRADOR', 'PUBLICADO', 'ABIERTO', 'CUPO_COMPLETO'];

export function CompanyShiftDetailPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  // Se refresca cada minuto para ver llegadas y habilitar acciones a tiempo
  const q = useQuery({ queryKey: ['company-shift', id], queryFn: () => shiftsService.companyDetail(id), refetchInterval: 60_000 });
  const [finishOpen, setFinishOpen] = useState(false);
  const now = useNow();
  const [slotsOpen, setSlotsOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [slots, setSlots] = useState(1);
  const [reason, setReason] = useState('');
  const [showCandidates, setShowCandidates] = useState(false);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['company-shift', id] });
    qc.invalidateQueries({ queryKey: ['my-shifts'] });
    qc.invalidateQueries({ queryKey: ['candidates', id] });
  };
  const onError = (e: Error) => toast(e.message, 'error');

  const publish = useMutation({ mutationFn: () => shiftsService.publish(id), onSuccess: () => (toast('Turno publicado', 'success'), refresh()), onError });
  const updateSlots = useMutation({
    mutationFn: (n: number) => shiftsService.update(id, { requiredSlots: n }),
    onSuccess: () => {
      toast('Cupos actualizados', 'success');
      setSlotsOpen(false);
      refresh();
    },
    onError,
  });
  const cancel = useMutation({
    mutationFn: () => shiftsService.cancel(id, reason || undefined),
    onSuccess: () => {
      toast('Turno cancelado. Avisamos a las personas confirmadas.', 'success');
      setCancelOpen(false);
      refresh();
    },
    onError,
  });

  const attendance = useMutation({
    mutationFn: ({ a, action }: { a: ShiftAssignmentRow; action: 'in' | 'out' | 'noshow' }) =>
      action === 'in' ? shiftsService.checkIn(a.id) : action === 'out' ? shiftsService.checkOut(a.id) : shiftsService.noShow(a.id),
    onSuccess: (_r, v) => (toast(v.action === 'in' ? 'Llegada registrada' : v.action === 'out' ? 'Salida registrada' : 'Inasistencia registrada', 'success'), refresh()),
    onError,
  });
  const finish = useMutation({
    mutationFn: () => shiftsService.finish(id),
    onSuccess: (r) => {
      toast(`Turno finalizado: ${r.finished} con salida registrada${r.noShows ? `, ${r.noShows} sin asistencia` : ''}. Pedimos a cada persona firmar su cuenta de cobro.`, 'success');
      setFinishOpen(false);
      refresh();
    },
    onError,
  });

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const s = q.data;
  const confirmed = s.assignments.filter((a) => a.status !== 'CANCELADA');
  const open = s.status === 'PUBLICADO' || s.status === 'ABIERTO';
  const active = !['BORRADOR', 'CANCELADO', 'FINALIZADO'].includes(s.status);
  const started = now >= new Date(s.startsAt).getTime();
  const checkInOpen = active && now >= new Date(s.checkInOpensAt).getTime();
  const pendingArrivals = confirmed.filter((a) => a.status === 'CONFIRMADA').length;
  const hasBilling = confirmed.some((a) => a.billing);
  const allergies = confirmed.filter((a) => a.person.dietaryNotes);
  const showSizes = s.uniformItems.length > 0;

  return (
    <div className="stack">
      <Link to="/empresa" className="small">
        ← Volver al panel
      </Link>
      <PageHead
        title={s.title}
        status={<StatusBadge status={s.status} />}
        subtitle={`${s.sector.name} · ${whenLabel(s)}`}
        actions={
          <>
            {s.status === 'BORRADOR' && (
              <Button size="sm" onClick={() => publish.mutate()} loading={publish.isPending}>
                Publicar
              </Button>
            )}
            {EDITABLE.includes(s.status) && (
              <Button size="sm" variant="secondary" onClick={() => (setSlots(s.requiredSlots), setSlotsOpen(true))}>
                Cambiar cupos
              </Button>
            )}
            {active && started && confirmed.length > 0 && (
              <Button size="sm" onClick={() => setFinishOpen(true)}>
                Finalizar turno
              </Button>
            )}
            {EDITABLE.includes(s.status) && !started && (
              <Button size="sm" variant="danger" onClick={() => setCancelOpen(true)}>
                Cancelar turno
              </Button>
            )}
          </>
        }
      />

      {active && !started && confirmed.length > 0 && new Date(s.startsAt).getTime() - now < 12 * 3_600_000 && (
        <div className="alert alert-warning">
          El turno empieza {startsIn(s.startsAt, now)}. {checkInOpen ? 'Ya puedes registrar llegadas abajo.' : `Desde las ${formatTime(s.checkInOpensAt)} podrás registrar llegadas.`} Las personas también pueden marcar su llegada desde su celular.
        </div>
      )}
      {allergies.length > 0 && (
        <div className="alert alert-danger stack" style={{ gap: 4 }}>
          <strong>⚠ Alergias o restricciones alimentarias ({allergies.length})</strong>
          {allergies.map((a) => (
            <span key={a.id} className="small">
              {a.person.firstName} {a.person.lastName.charAt(0)}.: {a.person.dietaryNotes}
            </span>
          ))}
        </div>
      )}

      <div className="grid-2">
        <section className="card stack">
          <h2>Personal</h2>
          <SlotsBar filled={s.filledSlots} required={s.requiredSlots} />
          <div className="small">💵 {payLabel(s)}</div>
          <div className="small">
            📍 {s.locationName ? `${s.locationName} · ` : ''}
            {s.address}, {s.city}
          </div>
          {s.requirements.length > 0 && <div className="small">Requisitos: {s.requirements.join(' · ')}</div>}
          {s.requiredSkills.length > 0 && <div className="small">Habilidades deseadas: {s.requiredSkills.join(', ')}</div>}
          {s.benefits.length > 0 && <div className="small">Beneficios: {s.benefits.map((b) => b.name).join(', ')}</div>}
          {showSizes && (
            <div className="small">
              👕 Dotación: {uniformLabel(s.uniformItems)} · {s.uniformReturnable ? 'devolutiva' : 'no devolutiva'}
            </div>
          )}
          {s.foodDetails && <div className="small">🍽 Alimentación: {s.foodDetails}</div>}
          {s.minAge && <div className="small">Edad mínima: {s.minAge} años</div>}
        </section>
        <section className="card stack">
          <h2>Descripción</h2>
          <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{s.description}</p>
        </section>
      </div>

      <section className="card stack">
        <h2>Personas confirmadas ({confirmed.length})</h2>
        {checkInOpen && pendingArrivals > 0 && <p className="small muted">Registra la llegada de cada persona cuando se presente. {started ? 'Si alguien no llegó, márcalo como "No asistió".' : ''}</p>}
        {confirmed.length === 0 ? (
          <p className="muted small">Aún nadie ha confirmado. Cuando una persona acepte, aparecerá aquí con su teléfono.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Persona</th>
                  <th>Calificación</th>
                  {s.requiredSkills.length > 0 && <th>Habilidades</th>}
                  {showSizes && <th>Tallas</th>}
                  <th>Teléfono</th>
                  <th>Valor pactado</th>
                  <th>Asistencia</th>
                  <th>Estado</th>
                  {hasBilling && <th>Cuenta de cobro</th>}
                </tr>
              </thead>
              <tbody>
                {confirmed.map((a) => (
                  <tr key={a.id}>
                    <td data-label="Persona">
                      {a.person.firstName} {a.person.lastName}
                      {a.person.occupation && <div className="small muted">{a.person.occupation}</div>}
                    </td>
                    <td data-label="Calificación">{a.person.ratingCount ? `★ ${a.person.ratingAvg.toFixed(1)} (${a.person.ratingCount})` : 'Nueva'}</td>
                    {s.requiredSkills.length > 0 && (
                      <td data-label="Habilidades">
                        <SkillMatchLabel m={a.person.skillMatch} />
                      </td>
                    )}
                    {showSizes && <td data-label="Tallas">{sizesFor(a.person.sizes, s.uniformItems) ?? '—'}</td>}
                    <td data-label="Teléfono">{a.person.phone ? <a href={`tel:${a.person.phone}`}>{a.person.phone}</a> : '—'}</td>
                    <td data-label="Valor pactado">{formatMoney(a.agreedAmount)}</td>
                    <td data-label="Asistencia">
                      <AttendanceCell a={a} />
                      <div className="row" style={{ gap: 6, marginTop: 4 }}>
                        {a.status === 'CONFIRMADA' && checkInOpen && (
                          <Button size="sm" onClick={() => attendance.mutate({ a, action: 'in' })} loading={attendance.isPending && attendance.variables?.a.id === a.id && attendance.variables.action === 'in'}>
                            Llegó
                          </Button>
                        )}
                        {a.status === 'CONFIRMADA' && active && started && (
                          <Button size="sm" variant="secondary" onClick={() => attendance.mutate({ a, action: 'noshow' })} loading={attendance.isPending && attendance.variables?.a.id === a.id && attendance.variables.action === 'noshow'}>
                            No asistió
                          </Button>
                        )}
                        {a.status === 'EN_CURSO' && (
                          <Button size="sm" variant="secondary" onClick={() => attendance.mutate({ a, action: 'out' })} loading={attendance.isPending && attendance.variables?.a.id === a.id && attendance.variables.action === 'out'}>
                            Registrar salida
                          </Button>
                        )}
                      </div>
                    </td>
                    <td data-label="Estado">
                      <StatusBadge status={a.status} />
                    </td>
                    {hasBilling && (
                      <td data-label="Cuenta de cobro">
                        {a.billing ? (
                          <div className="stack" style={{ gap: 4, alignItems: 'flex-start' }}>
                            <StatusBadge status={a.billing.status} />
                            <Link to={`/empresa/cuentas/${a.billing.id}`} className={a.billing.status === 'FIRMADA' ? 'btn btn-sm' : 'btn btn-sm btn-secondary'}>
                              {a.billing.status === 'FIRMADA' ? 'Elegir pago' : 'Ver'}
                            </Link>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {s.paymentType === 'NEGOCIABLE' && <CounterOffersPanel shift={s} onChange={refresh} />}

      {open && s.availableSlots > 0 && (
        <section className="card stack">
          <div className="row-between">
            <h2>Candidatos sugeridos</h2>
            {!showCandidates && (
              <Button size="sm" variant="secondary" onClick={() => setShowCandidates(true)}>
                Ver candidatos
              </Button>
            )}
          </div>
          <p className="small muted">Personas validadas y disponibles, ordenadas por cercanía, compatibilidad, disponibilidad y calificación. La distancia ordena; no descarta.</p>
          {showCandidates && <CandidatesList shiftId={id} />}
        </section>
      )}

      <Modal title="Cambiar número de personas" open={slotsOpen} onClose={() => setSlotsOpen(false)}>
        <p className="small muted">Ya hay {s.filledSlots} confirmada(s): no puedes pedir menos que eso.</p>
        <Input label="Personas requeridas" type="number" min={Math.max(1, s.filledSlots)} max={500} value={slots} onChange={(e) => setSlots(Number(e.target.value))} />
        <Button onClick={() => updateSlots.mutate(slots)} loading={updateSlots.isPending} disabled={slots < Math.max(1, s.filledSlots)}>
          Guardar
        </Button>
      </Modal>

      <Modal title="Finalizar turno" open={finishOpen} onClose={() => setFinishOpen(false)}>
        <p>
          ¿Confirmas que el turno terminó? Quienes están en curso quedarán con salida registrada ahora.
          {pendingArrivals > 0 && <strong> {pendingArrivals} persona(s) sin llegada registrada quedarán como "No asistió".</strong>}
        </p>
        <p className="small muted">Le pediremos a cada persona que trabajó que firme su cuenta de cobro. Cuando la firme, elegirás cómo pagarle.</p>
        <Button onClick={() => finish.mutate()} loading={finish.isPending}>
          Sí, finalizar turno
        </Button>
      </Modal>

      <Modal title="Cancelar turno" open={cancelOpen} onClose={() => setCancelOpen(false)}>
        <p>
          Se cancelará el turno y se notificará a {confirmed.length} persona(s) confirmada(s)
          {s.counterOffers.length ? ` y ${s.counterOffers.length} con contraoferta pendiente` : ''}. Esta acción no se puede deshacer.
        </p>
        <Textarea label="Motivo (se envía a las personas)" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        <Button variant="danger" onClick={() => cancel.mutate()} loading={cancel.isPending}>
          Sí, cancelar turno
        </Button>
      </Modal>
    </div>
  );
}

function AttendanceCell({ a }: { a: ShiftAssignmentRow }) {
  if (!a.startedAt) return <span className="small muted">{a.status === 'NO_ASISTIO' ? 'No llegó' : 'Sin llegada'}</span>;
  const where = (m: number | null) => (m === null ? '' : m < 1000 ? ` · a ${m} m del lugar` : ` · a ${(m / 1000).toFixed(1)} km del lugar`);
  const who = (by: string | null) => (by === 'EMPRESA' ? ' (empresa)' : '');
  return (
    <span className="small">
      Llegó {formatTime(a.startedAt)}
      {who(a.startedBy)}
      {where(a.checkInMeters)}
      {a.finishedAt && (
        <>
          <br />
          Salió {formatTime(a.finishedAt)}
          {who(a.finishedBy)}
          {where(a.checkOutMeters)}
        </>
      )}
    </span>
  );
}

function CandidatesList({ shiftId }: { shiftId: string }) {
  const q = useQuery({ queryKey: ['candidates', shiftId], queryFn: () => shiftsService.candidates(shiftId) });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const c = q.data;
  if (c.candidates.length === 0)
    return <EmptyState title="Aún no hay personas elegibles">Cuando más personas validadas se registren cerca, aparecerán aquí.</EmptyState>;
  return (
    <div className="stack">
      <p className="small">
        Buscamos hasta {c.radiusKm ?? '—'} km
        {c.expansion.length > 1 && ` (ampliando ${c.expansion.map((e) => `${e.radiusKm} km`).join(' → ')})`}
        {!c.reachedTarget && ' · incluimos personas más lejanas porque no alcanzaban para los cupos'}.
      </p>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Persona</th>
              <th>Distancia</th>
              <th>Habilidades</th>
              <th>Calificación</th>
              <th>Afinidad</th>
            </tr>
          </thead>
          <tbody>
            {c.candidates.map((p) => (
              <tr key={p.personId}>
                <td data-label="Persona">
                  <strong>{p.name}</strong>
                  {p.occupation && <div className="small muted">{p.occupation}</div>}
                </td>
                <td data-label="Distancia">
                  {formatDistance(p.distanceKm)}
                  {p.outsideMaxRadius && <div className="small muted">fuera del radio</div>}
                </td>
                <td data-label="Habilidades">{p.skillMatch.matched.length + p.skillMatch.missing.length > 0 ? <SkillMatchLabel m={p.skillMatch} /> : p.skills.slice(0, 4).join(', ') || '—'}</td>
                <td data-label="Calificación">{p.ratingCount ? `★ ${p.ratingAvg.toFixed(1)}` : 'Nueva'}</td>
                <td data-label="Afinidad">{Math.round(p.score * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
