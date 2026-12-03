import type { CompanyShiftDetail } from '../../types/shift';
import { formatDateTime, formatMoney } from '../../utils/format';

/** Contraofertas pendientes de un turno negociable. */
export function CounterOffersPanel({ shift }: { shift: CompanyShiftDetail; onChange: () => void }) {
  return (
    <section className="card stack">
      <h2>Contraofertas pendientes ({shift.counterOffers.length})</h2>
      {shift.counterOffers.length === 0 ? (
        <p className="small muted">Cuando alguien proponga otro valor, lo verás aquí.</p>
      ) : (
        shift.counterOffers.map((c) => (
          <div key={c.id} className="card card-flat row-between">
            <div>
              <strong>
                {c.person.firstName} {c.person.lastName.charAt(0)}.
              </strong>{' '}
              propone {formatMoney(c.proposedAmount)} <span className="muted small">(publicado: {formatMoney(c.originalAmount)})</span>
              {c.message && <div className="small">“{c.message}”</div>}
              <div className="small muted">{formatDateTime(c.createdAt)}</div>
            </div>
          </div>
        ))
      )}
    </section>
  );
}
