import { useState } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { shiftsService } from "../../services/shifts.service";
import {
  EmptyState,
  ErrorState,
  Loading,
  PageHead,
  StatusBadge,
} from "../../components/ui";
import { DateTile, Info, whenLabel } from "../../components/ShiftBits";
import {
  ShiftList,
  ViewToggle,
  useListView,
  type ListView,
} from "../../components/ShiftList";
import { formatMoney } from "../../utils/format";
import { AttendanceBar } from "../../components/AttendanceBar";
import { uniformLabel } from "../../utils/shiftExtras";
import type { BillingRef } from "../../types/billing";

type View = "proximos" | "historial" | "propuestas";

/** Mis turnos: confirmados próximos, historial y propuestas (contraofertas). */
export function MyShiftsPage() {
  const [view, setView] = useState<View>("proximos");
  const [listView, setListView] = useListView();
  return (
    <div className="stack">
      <PageHead title="Mis turnos" />
      <div className="row-between">
        <div className="chips" role="tablist">
          {(
            [
              ["proximos", "Próximos"],
              ["propuestas", "Mis propuestas"],
              ["historial", "Historial"],
            ] as [View, string][]
          ).map(([v, l]) => (
            <button
              key={v}
              role="tab"
              className="chip"
              aria-pressed={view === v}
              aria-selected={view === v}
              onClick={() => setView(v)}
            >
              {l}
            </button>
          ))}
        </div>
        <ViewToggle view={listView} onChange={setListView} />
      </div>
      {view === "propuestas" ? (
        <Offers listView={listView} />
      ) : (
        <Assignments view={view} listView={listView} />
      )}
    </div>
  );
}

function Assignments({
  view,
  listView,
}: {
  view: "proximos" | "historial";
  listView: ListView;
}) {
  const qc = useQueryClient();
  // En "próximos" se refresca cada minuto para que el aviso de inicio aparezca a tiempo
  const q = useQuery({
    queryKey: ["my-assignments", view],
    queryFn: () => shiftsService.myAssignments(view),
    refetchInterval: view === "proximos" ? 60_000 : false,
  });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data)
    return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.data.length === 0)
    return (
      <EmptyState
        title={
          view === "proximos"
            ? "No tienes turnos confirmados"
            : "Aún no hay historial"
        }
        action={
          <Link to="/persona" className="btn">
            Ver turnos cerca de ti
          </Link>
        }
      />
    );
  return (
    <ShiftList view={listView}>
      {q.data.map((a) => (
        <div key={a.id} className="card shift-item">
          <Link to={`/persona/turnos/${a.shift.id}`} className="shift-link">
            <div className="shift-head">
              <DateTile iso={a.shift.startsAt} />
              <h3>{a.shift.title}</h3>
              <StatusBadge status={a.status} />
              <span className="small muted">{a.shift.company.tradeName}</span>
            </div>
            <div className="shift-info">
              <Info icon="clock">{whenLabel(a.shift)}</Info>
              {a.shift.address && (
                <Info icon="pin">
                  {a.shift.locationName ? `${a.shift.locationName} · ` : ""}
                  {a.shift.address}, {a.shift.city}
                </Info>
              )}
              <Info icon="cash">
                {formatMoney(a.agreedAmount)}
                {a.viaCounterOffer ? " (contraoferta aceptada)" : ""}
              </Info>
            </div>
            <div className="shift-side">
              {a.contact && (
                <Info icon="phone">
                  {a.contact.name}: {a.contact.phone}
                </Info>
              )}
              {a.shift.uniformItems.length > 0 && (
                <Info icon="shirt">
                  Dotación: {uniformLabel(a.shift.uniformItems)}
                  {a.shift.uniformReturnable ? " (devolutiva)" : ""}
                </Info>
              )}
              {a.shift.foodDetails && (
                <Info icon="food">{a.shift.foodDetails}</Info>
              )}
            </div>
          </Link>
          {a.billing && <BillingLink billing={a.billing} />}
          {view === "proximos" && (
            <AttendanceBar
              assignment={a}
              shift={a.shift}
              checkInOpensAt={a.checkInOpensAt}
              onChange={() =>
                qc.invalidateQueries({ queryKey: ["my-assignments"] })
              }
            />
          )}
        </div>
      ))}
    </ShiftList>
  );
}

const BILLING_CTA: Record<BillingRef["status"], string> = {
  PENDIENTE_FIRMA: "Firmar cuenta de cobro",
  FIRMADA: "Ver cuenta de cobro",
  PAGO_INFORMADO: "Confirmar pago",
  PAGO_NO_RECIBIDO: "Ver cuenta de cobro",
  PAGO_CONFIRMADO: "Ver cuenta de cobro",
};

/** Acceso a la cuenta de cobro del turno (firmar, confirmar pago, calificar). */
function BillingLink({ billing }: { billing: BillingRef }) {
  const urgent = billing.status === "PENDIENTE_FIRMA" || billing.status === "PAGO_INFORMADO";
  return (
    <div className="row-between" style={{ borderTop: "1px solid var(--line)", paddingTop: 8 }}>
      <StatusBadge status={billing.status} />
      <Link to={`/persona/cuentas/${billing.id}`} className={urgent ? "btn btn-sm" : "btn btn-sm btn-secondary"}>
        {BILLING_CTA[billing.status]}
      </Link>
    </div>
  );
}

function Offers({ listView }: { listView: ListView }) {
  const q = useQuery({
    queryKey: ["my-offers"],
    queryFn: shiftsService.myOffers,
  });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data)
    return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.data.length === 0)
    return (
      <EmptyState title="No has hecho propuestas">
        En los turnos negociables puedes proponer otro valor.
      </EmptyState>
    );
  return (
    <ShiftList view={listView}>
      {q.data.map((o) => (
        <Link
          key={o.id}
          to={`/persona/turnos/${o.shift.id}`}
          className="card shift-item shift-link"
        >
          <div className="shift-head">
            <DateTile iso={o.shift.startsAt} />
            <h3>{o.shift.title}</h3>
            <StatusBadge status={o.status} />
            <span className="small muted">{o.shift.company.tradeName}</span>
          </div>
          <div className="shift-info">
            <Info icon="clock">{whenLabel(o.shift)}</Info>
          </div>
          <div className="shift-side">
            <span>
              Propusiste {formatMoney(o.proposedAmount)} · publicado{" "}
              {formatMoney(o.originalAmount)}
            </span>
          </div>
        </Link>
      ))}
    </ShiftList>
  );
}
