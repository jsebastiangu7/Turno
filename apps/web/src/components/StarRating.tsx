import { useState } from 'react';

/** Selector de 1 a 5 estrellas (o solo lectura con `readOnly`). */
export function StarRating({ value, onChange, readOnly, size = 32 }: { value: number; onChange?: (v: number) => void; readOnly?: boolean; size?: number }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="stars" role={readOnly ? 'img' : 'radiogroup'} aria-label={readOnly ? `${value} de 5 estrellas` : 'Calificación'}>
      {[1, 2, 3, 4, 5].map((n) =>
        readOnly ? (
          <span key={n} className={n <= shown ? 'star on' : 'star'} style={{ fontSize: size }} aria-hidden>
            ★
          </span>
        ) : (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} estrella${n > 1 ? 's' : ''}`}
            className={n <= shown ? 'star on' : 'star'}
            style={{ fontSize: size }}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(0)}
            onClick={() => onChange?.(n)}
          >
            ★
          </button>
        ),
      )}
    </div>
  );
}
