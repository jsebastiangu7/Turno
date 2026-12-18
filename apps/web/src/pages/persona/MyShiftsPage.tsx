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
import { whenLabel } from "../../components/ShiftBits";
import { formatMoney } from "../../utils/format";
import { AttendanceBar } from "../../components/AttendanceBar";
import { uniformLabel } from "../../utils/shiftExtras";
import type { BillingRef } from "../../types/billing";

type View = "proximos" | "historial" | "propuestas";

/** Mis turnos: confirmados próximos, historial y propuestas (contraofertas). */
export function MyShiftsPage() {
  const [view, setView] = useState<View>("proximos");
  return (
    <div className="stack">
      <PageHead title="Mis turnos" />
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
      {view === "propuestas" ? <Offers /> : <Assignments view={view} />}
    </div>
  );
}

function Assignments({ view }: { view: "proximos" | "historial" }) {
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
    <div className="grid">
      {q.data.map((a) => (
        <div key={a.id} className="card stack" style={{ gap: 6 }}>
          <Link
            to={`/persona/turnos/${a.shift.id}`}
            className="stack"
            style={{ gap: 6, color: "inherit", textDecoration: "none" }}
          >
            <div className="row-between" style={{ alignItems: "flex-start" }}>
              <h3 style={{ margin: 0 }}>{a.shift.title}</h3>
              <StatusBadge status={a.status} />
            </div>
            <span className="small muted">{a.shift.company.tradeName}</span>
            <span className="small">🕒 {whenLabel(a.shift)}</span>
            {a.shift.address && (
              <span className="small">
                📍 {a.shift.locationName ? `${a.shift.locationName} · ` : ""}
                {a.shift.address}, {a.shift.city}
              </span>
            )}
            <span className="small">
              💵 {formatMoney(a.agreedAmount)}
              {a.viaCounterOffer ? " (contraoferta aceptada)" : ""}
            </span>
            {a.contact && (
              <span className="small">
                ☎ {a.contact.name}: {a.contact.phone}
              </span>
            )}
            {a.shift.uniformItems.length > 0 && (
              <span className="small">
                👕 Dotación: {uniformLabel(a.shift.uniformItems)}
                {a.shift.uniformReturnable ? " (devolutiva)" : ""}
              </span>
            )}
            {a.shift.foodDetails && (
              <span className="small">🍽 {a.shift.foodDetails}</span>
            )}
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
    </div>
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

function Offers() {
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
    <div className="grid">
      {q.data.map((o) => (
        <Link
          key={o.id}
          to={`/persona/turnos/${o.shift.id}`}
          className="card stack"
          style={{ gap: 6, color: "inherit", textDecoration: "none" }}
        >
          <div className="row-between" style={{ alignItems: "flex-start" }}>
            <h3 style={{ margin: 0 }}>{o.shift.title}</h3>
            <StatusBadge status={o.status} />
          </div>
          <span className="small muted">{o.shift.company.tradeName}</span>
          <span className="small">🕒 {whenLabel(o.shift)}</span>
          <span className="small">
            Propusiste {formatMoney(o.proposedAmount)} · publicado{" "}
            {formatMoney(o.originalAmount)}
          </span>
        </Link>
      ))}
    </div>
  );
}
