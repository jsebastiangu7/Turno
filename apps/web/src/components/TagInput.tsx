import { useState, type KeyboardEvent } from 'react';

/** Lista de etiquetas libres (habilidades, requisitos). Enter o coma agrega. */
export function TagInput({ label, value, onChange, placeholder, hint }: { label: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string; hint?: string }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (v && !value.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...value, v]);
    setDraft('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add();
    }
  };
  return (
    <div className="field">
      <label className="field-label">{label}</label>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} onBlur={add} placeholder={placeholder} aria-label={label} />
        <button type="button" className="btn btn-secondary" onClick={add}>
          Agregar
        </button>
      </div>
      {hint && <span className="hint">{hint}</span>}
      {value.length > 0 && (
        <div className="chips">
          {value.map((t) => (
            <button key={t} type="button" className="chip" aria-pressed="true" onClick={() => onChange(value.filter((x) => x !== t))} title="Quitar">
              {t} ✕
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Selección múltiple con chips (sectores, beneficios, días…). */
export function ChipSelect<T extends string | number>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void }) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="chips" role="group" aria-label={label}>
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <button key={String(o.value)} type="button" className="chip" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])}>
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const DAYS = [
  { value: 1, label: 'Lun' },
  { value: 2, label: 'Mar' },
  { value: 3, label: 'Mié' },
  { value: 4, label: 'Jue' },
  { value: 5, label: 'Vie' },
  { value: 6, label: 'Sáb' },
  { value: 7, label: 'Dom' },
];

export const SLOTS = [
  { value: 'MANANA' as const, label: 'Mañana' },
  { value: 'TARDE' as const, label: 'Tarde' },
  { value: 'NOCHE' as const, label: 'Noche' },
  { value: 'MADRUGADA' as const, label: 'Madrugada' },
];
