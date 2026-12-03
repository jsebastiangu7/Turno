import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shiftsService } from '../../services/shifts.service';
import { useToast } from '../../contexts/ToastContext';
import { Button, EmptyState, ErrorState, Input, Loading, Modal, PageHead, StatusBadge, Textarea } from '../../components/ui';
import { SlotsBar, payLabel, whenLabel } from '../../components/ShiftBits';
import { CounterOffersPanel } from './CounterOffersPanel';
import { formatDistance, formatMoney } from '../../utils/format';

const EDITABLE = ['BORRADOR', 'PUBLICADO', 'ABIERTO', 'CUPO_COMPLETO'];

export function CompanyShiftDetailPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['company-shift', id], queryFn: () => shiftsService.companyDetail(id) });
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

  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const s = q.data;
  const confirmed = s.assignments.filter((a) => a.status === 'CONFIRMADA' || a.status === 'EN_CURSO' || a.status === 'FINALIZADA');
  const open = s.status === 'PUBLICADO' || s.status === 'ABIERTO';

  return (
    <div className="stack">
      <Link to="/empresa" className="small">
        ← Volver al panel
      </Link>
      <PageHead
        title={s.title}
        subtitle={`${s.sector.name} · ${whenLabel(s)}`}
        actions={
          <>
            <StatusBadge status={s.status} />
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
            {EDITABLE.includes(s.status) && (
              <Button size="sm" variant="danger" onClick={() => setCancelOpen(true)}>
                Cancelar turno
              </Button>
            )}
          </>
        }
      />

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
          {s.requiredSkills.length > 0 && <div className="small">Habilidades obligatorias: {s.requiredSkills.join(', ')}</div>}
          {s.benefits.length > 0 && <div className="small">Beneficios: {s.benefits.map((b) => b.name).join(', ')}</div>}
          {s.minAge && <div className="small">Edad mínima: {s.minAge} años</div>}
        </section>
        <section className="card stack">
          <h2>Descripción</h2>
          <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{s.description}</p>
        </section>
      </div>

      <section className="card stack">
        <h2>Personas confirmadas ({confirmed.length})</h2>
        {confirmed.length === 0 ? (
          <p className="muted small">Aún nadie ha confirmado. Cuando una persona acepte, aparecerá aquí con su teléfono.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Persona</th>
                  <th>Ocupación</th>
                  <th>Calificación</th>
                  <th>Teléfono</th>
                  <th>Valor pactado</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {confirmed.map((a) => (
                  <tr key={a.id}>
                    <td data-label="Persona">
                      {a.person.firstName} {a.person.lastName}
                    </td>
                    <td data-label="Ocupación">{a.person.occupation ?? '—'}</td>
                    <td data-label="Calificación">{a.person.ratingCount ? `★ ${a.person.ratingAvg.toFixed(1)} (${a.person.ratingCount})` : 'Nueva'}</td>
                    <td data-label="Teléfono">{a.person.phone ? <a href={`tel:${a.person.phone}`}>{a.person.phone}</a> : '—'}</td>
                    <td data-label="Valor pactado">{formatMoney(a.agreedAmount)}</td>
                    <td data-label="Estado">
                      <StatusBadge status={a.status} />
                    </td>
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
                <td data-label="Habilidades">{p.skills.slice(0, 4).join(', ') || '—'}</td>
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
