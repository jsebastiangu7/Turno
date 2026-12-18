import { useId } from 'react';

/**
 * Marca de Turnea (alternativa 4.5 "En movimiento"): una "t" donde se cruzan
 * empresa (barra azul, inclinada hacia arriba) y persona (trazo naranja).
 * Funciona sin fondo sobre claro y oscuro. `tone="light"` para fondos oscuros;
 * `tone="mono"` para fondos naranja (perfil Persona), donde el naranja se perdería.
 */
export function Logo({ tone = 'dark', size = 32, showName = true }: { tone?: 'dark' | 'light' | 'mono'; size?: number; showName?: boolean }) {
  const id = useId().replace(/:/g, '');
  const orange = `${id}-o`;
  const blue = `${id}-b`;
  const mono = tone === 'mono';
  return (
    <span className={`logo logo-${tone}`}>
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <linearGradient id={orange} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="48" y2="48">
            <stop offset="0" stopColor="#F28907" />
            <stop offset="1" stopColor="#F5A623" />
          </linearGradient>
          <linearGradient id={blue} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="48" y2="48">
            <stop offset="0" stopColor="#076DF2" />
            <stop offset="1" stopColor="#0785F2" />
          </linearGradient>
        </defs>
        <path d="M22 7v23.5q0 8 8 8h5" stroke={mono ? '#fff' : `url(#${orange})`} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M9.5 22.5L38 14" stroke={mono ? '#033F73' : `url(#${blue})`} strokeWidth="8.5" strokeLinecap="round" />
        <circle cx="22" cy="18.8" r="2.5" fill={mono ? '#F28907' : '#fff'} />
      </svg>
      {showName && (
        <span className="logo-name">
          Turn<span className="logo-accent">ea</span>
        </span>
      )}
    </span>
  );
}
