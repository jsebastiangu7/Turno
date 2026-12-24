import type { ReactNode } from 'react';
import { Icon } from './Icon';

/** Datos clave del perfil, debajo de la cabecera. */
export function ProfileFacts({ facts }: { facts: { icon: string; label: string; value: string }[] }) {
  return (
    <dl className="facts">
      {facts.map((f) => (
        <div key={f.icon} className="card">
          <span className="stat-ic">
            <Icon name={f.icon} size={20} />
          </span>
          <div>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

/** Sección de un formulario: en pantallas anchas el título queda a la izquierda y los campos a la derecha. */
export function FormSection({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="form-section">
      <header>
        <h2>{title}</h2>
        {text && <p className="small muted">{text}</p>}
      </header>
      <div className="stack">{children}</div>
    </section>
  );
}
