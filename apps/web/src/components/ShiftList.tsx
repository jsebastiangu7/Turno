import type { ReactNode } from 'react';
import { useStoredChoice } from '../hooks/useStoredChoice';
import { Icon } from './Icon';

export type ListView = 'tarjetas' | 'lista';

const VIEWS: { value: ListView; label: string; icon: string }[] = [
  { value: 'tarjetas', label: 'Tarjetas', icon: 'grid' },
  { value: 'lista', label: 'Lista', icon: 'list' },
];

/** Vista elegida para los listados de turnos; se recuerda en este navegador. */
export function useListView() {
  return useStoredChoice<ListView>('turnea:vista', ['tarjetas', 'lista'], 'tarjetas');
}

export function ViewToggle({ view, onChange }: { view: ListView; onChange: (v: ListView) => void }) {
  return (
    <div className="view-toggle" role="group" aria-label="Ver turnos en">
      {VIEWS.map((v) => (
        <button key={v.value} type="button" aria-pressed={view === v.value} onClick={() => onChange(v.value)}>
          <Icon name={v.icon} size={18} />
          {v.label}
        </button>
      ))}
    </div>
  );
}

/** Contenedor de turnos. Cada hijo es un .shift-item con .shift-head, .shift-info y .shift-side. */
export function ShiftList({ view, children }: { view: ListView; children: ReactNode }) {
  return (
    <div className="shift-list" data-view={view}>
      {children}
    </div>
  );
}
