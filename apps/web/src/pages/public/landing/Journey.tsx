import { useCallback, useRef, useState, type CSSProperties } from 'react';
import { useScrollProgress } from '../../../hooks/useScrollProgress';
import { Icon } from '../../../components/Icon';

/**
 * Recorrido por el mapa: la sección queda fija y el scroll mueve la cámara. El turno aparece, el
 * radio crece de 1 a 3 y 5 km y las personas confirman hasta completar los cupos.
 */

const CHAPTERS = [
  { title: 'Publicas el turno', text: 'Lugar, fecha, horario, pago y cupos. Se muestra de inmediato a las personas cercanas.' },
  { title: 'Primero, quien está a 1 km', text: 'Turnea busca al lado del evento. Menos transporte, menos inasistencias.' },
  { title: 'Si faltan cupos, el radio crece', text: 'Pasa a 3, 5, 10 y 20 km hasta cubrir lo que pediste. Tú no llamas a nadie.' },
  { title: 'Cupo completo', text: 'Cada cupo se ocupa una sola vez. Sigues la llegada y la salida de cada persona en vivo.' },
];
const CHAPTER_AT = [0, 0.2, 0.42, 0.76];

/** Tramos en que el radio se expande: desde, hasta, km al terminar. */
const RADIUS = [
  [0.2, 0.28, 1],
  [0.42, 0.5, 3],
  [0.57, 0.65, 5],
] as const;

const KM = 128; // px del plano por kilómetro
const SIZE = 1800;
const MID = SIZE / 2;

/** Personas: iniciales, km y ángulo respecto al evento, y avance en que confirman. */
const PEOPLE = [
  { ini: 'LG', km: 0.95, deg: 200, at: 0.29 },
  { ini: 'AM', km: 1, deg: 335, at: 0.34 },
  { ini: 'VR', km: 2.1, deg: 95, at: 0.5 },
  { ini: 'JC', km: 2.6, deg: 250, at: 0.53 },
  { ini: 'DP', km: 2.4, deg: 20, at: 0.55 },
  { ini: 'SM', km: 4.1, deg: 160, at: 0.66 },
  { ini: 'NR', km: 4.4, deg: 300, at: 0.69 },
  { ini: 'CT', km: 3.9, deg: 60, at: 0.72 },
].map((p) => {
  const rad = (p.deg * Math.PI) / 180;
  return { ...p, x: MID + Math.cos(rad) * p.km * KM, y: MID + Math.sin(rad) * p.km * KM };
});

const ease = (t: number) => 1 - (1 - t) ** 3;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function radiusAt(p: number) {
  let km = 0;
  for (const [from, to, target] of RADIUS) {
    if (p < from) break;
    km = mix(km, target, ease(Math.min(1, (p - from) / (to - from))));
  }
  return km;
}

/** Manzanas del mapa: cuadrícula fija con avenidas; algunas son parques. */
const BLOCKS = Array.from({ length: 144 }, (_, i) => {
  const col = i % 12;
  const row = Math.floor(i / 12);
  return { x: col * 150 + 12, y: row * 150 + 12, park: (col * 7 + row * 5) % 17 === 0, tone: (col * 3 + row * 11) % 4 };
});

export function Journey() {
  const [chapter, setChapter] = useState(0);
  const [confirmed, setConfirmed] = useState(0);
  const [km, setKm] = useState(0);
  const plane = useRef<HTMLDivElement>(null);

  const onProgress = useCallback((p: number) => {
    setChapter(CHAPTER_AT.findLastIndex((at) => p >= at));
    setConfirmed(PEOPLE.filter((x) => p >= x.at).length);
    const radius = radiusAt(p);
    setKm(Math.round(radius));
    const el = plane.current;
    if (!el) return;
    const t = p * p * (3 - 2 * p);
    const fit = Math.min(1, Math.max(0.52, window.innerWidth / 1250));
    el.style.setProperty('--rx', `${mix(28, 56, Math.min(1, t * 1.6))}deg`);
    el.style.setProperty('--rz', `${mix(-34, 24, t)}deg`);
    el.style.setProperty('--zoom', String(mix(1.15, 0.62, Math.min(1, t * 1.35)) * fit));
    el.style.setProperty('--radius', String(radius / 5));
  }, []);
  const ref = useScrollProgress<HTMLElement>(onProgress);

  return (
    <section ref={ref} className="lp-journey" aria-label="Así se llena un turno">
      <div className="lp-journey-stage">
        <div className="lp-map" aria-hidden="true">
          <div ref={plane} className="lp-map-plane">
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE}>
              {BLOCKS.map((b) => (
                <rect key={`${b.x}-${b.y}`} x={b.x} y={b.y} width="126" height="126" rx="14" className={b.park ? 'park' : `tone-${b.tone}`} />
              ))}
              <path className="river" d="M-40 1330C300 1210 420 1490 760 1400S1240 1130 1840 1290" />
              <path className="avenue" d="M-20 380 1820 1010M610-20 1130 1820" />
              {PEOPLE.map((p, i) => (
                <path
                  key={p.ini}
                  className={`route ${i < confirmed ? 'on' : ''}`}
                  pathLength={1}
                  d={`M${p.x} ${p.y}Q${(p.x + MID) / 2 + (p.y - MID) * 0.18} ${(p.y + MID) / 2 - (p.x - MID) * 0.18} ${MID} ${MID}`}
                />
              ))}
            </svg>
            <span className="lp-map-ring" style={{ width: 10 * KM, height: 10 * KM }} />
            {PEOPLE.map((p, i) => (
              <span key={p.ini} className={`lp-pin ${i < confirmed ? 'on' : ''}`} style={{ left: p.x, top: p.y }}>
                <b>{p.ini}</b>
              </span>
            ))}
            <span className="lp-pin lp-pin-event" style={{ left: MID, top: MID }}>
              <b>
                <Icon name="briefcase" size={30} />
              </b>
            </span>
          </div>
        </div>

        <div className="container lp-journey-copy">
          <ol>
            {CHAPTERS.map((c, i) => (
              <li key={c.title} data-state={i === chapter ? 'on' : i < chapter ? 'past' : 'next'}>
                <h2>{c.title}</h2>
                <p>{c.text}</p>
              </li>
            ))}
          </ol>
          <div className="lp-journey-hud" aria-hidden="true">
            <div className="row-between">
              <strong>Meseros para un evento</strong>
              <span>{km ? `Radio: ${km} km` : 'Recién publicado'}</span>
            </div>
            <div className="lp-seats">
              {PEOPLE.map((p, i) => (
                <i key={p.ini} className={i < confirmed ? 'on' : ''} style={{ '--i': i } as CSSProperties} />
              ))}
            </div>
            <span>{confirmed} de 8 cupos confirmados</span>
          </div>
        </div>
      </div>
    </section>
  );
}
