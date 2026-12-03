import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminService, type ConfigEntry } from '../../services/admin.service';
import { useToast } from '../../contexts/ToastContext';
import { Button, ErrorState, Loading, PageHead } from '../../components/ui';
import type { CatalogItem } from '../../types/domain';

const WEIGHT_LABEL: Record<string, string> = {
  distance: 'Distancia',
  compatibility: 'Compatibilidad',
  availability: 'Disponibilidad',
  time: 'Fecha / hora',
  pay: 'Remuneración',
  relevance: 'Relevancia (sector)',
};

function ConfigRow({ entry }: { entry: ConfigEntry }) {
  const qc = useQueryClient();
  const toast = useToast();
  const initial = Array.isArray(entry.value) ? (entry.value as number[]).join(', ') : typeof entry.value === 'number' ? String(entry.value) : '';
  const [text, setText] = useState(initial);
  const [weights, setWeights] = useState<Record<string, number>>(typeof entry.value === 'object' && !Array.isArray(entry.value) ? (entry.value as Record<string, number>) : {});
  const save = useMutation({
    mutationFn: () => {
      let value: unknown;
      if (Array.isArray(entry.default)) value = text.split(',').map((x) => Number(x.trim())).filter((x) => !Number.isNaN(x));
      else if (typeof entry.default === 'number') value = Number(text);
      else value = weights;
      return adminService.setConfig(entry.key, value);
    },
    onSuccess: () => {
      toast('Parámetro actualizado', 'success');
      qc.invalidateQueries({ queryKey: ['admin-config'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const isWeights = typeof entry.default === 'object' && !Array.isArray(entry.default);
  return (
    <div className="card card-flat stack" style={{ ['--gap' as string]: '10px' }}>
      <div>
        <strong>{entry.description}</strong>
        <div className="small muted">
          <code>{entry.key}</code>
        </div>
      </div>
      {isWeights ? (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
          {Object.keys(entry.default as object).map((k) => (
            <label key={k} className="field small">
              <span>{WEIGHT_LABEL[k] ?? k}</span>
              <input className="input" type="number" step="0.05" min="0" value={weights[k] ?? 0} onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })} />
            </label>
          ))}
        </div>
      ) : (
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} aria-label={entry.key} />
      )}
      <div>
        <Button size="sm" onClick={() => save.mutate()} loading={save.isPending}>
          Guardar
        </Button>
      </div>
    </div>
  );
}

function CatalogList({ kind, title, items }: { kind: 'sectors' | 'benefits'; title: string; items: CatalogItem[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-catalog'] });
  const create = useMutation({
    mutationFn: () => adminService.createCatalog(kind, name),
    onSuccess: () => {
      setName('');
      refresh();
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  const toggle = useMutation({ mutationFn: (i: CatalogItem) => adminService.updateCatalog(kind, i.id, { isActive: !i.isActive }), onSuccess: refresh });
  return (
    <div className="card stack">
      <h2>{title}</h2>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input className="input" placeholder="Nuevo…" value={name} onChange={(e) => setName(e.target.value)} aria-label={`Nuevo ${title}`} />
        <Button onClick={() => create.mutate()} disabled={name.trim().length < 2} loading={create.isPending}>
          Agregar
        </Button>
      </div>
      <div className="chips">
        {items.map((i) => (
          <button key={i.id} className="chip" aria-pressed={!!i.isActive} onClick={() => toggle.mutate(i)} title={i.isActive ? 'Desactivar' : 'Activar'}>
            {i.name} {i.isActive ? '' : '(inactivo)'}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AdminSettingsPage() {
  const config = useQuery({ queryKey: ['admin-config'], queryFn: adminService.config });
  const catalog = useQuery({ queryKey: ['admin-catalog'], queryFn: adminService.catalog });
  if (config.isLoading || catalog.isLoading) return <Loading />;
  if (config.error || catalog.error) return <ErrorState error={config.error ?? catalog.error} />;
  return (
    <div className="stack">
      <PageHead title="Configuración" subtitle="Parámetros del motor de proximidad y catálogos" />
      <h2>Motor de proximidad y ranking</h2>
      {config.data!.map((e) => (
        <ConfigRow key={e.key} entry={e} />
      ))}
      <div className="grid-2">
        <CatalogList kind="sectors" title="Sectores" items={catalog.data!.sectors} />
        <CatalogList kind="benefits" title="Beneficios" items={catalog.data!.benefits} />
      </div>
      <div className="card stack">
        <h2>Tipos de documento</h2>
        {catalog.data!.documentTypes.map((t) => (
          <div key={t.id} className="row-between small">
            <span>
              <strong>{t.name}</strong> · {t.appliesTo === 'EMPRESA' ? 'Empresa' : 'Persona'}
            </span>
            <span className={`badge ${t.isRequired ? 'badge-brand' : ''}`}>{t.isRequired ? 'Obligatorio' : 'Opcional'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
