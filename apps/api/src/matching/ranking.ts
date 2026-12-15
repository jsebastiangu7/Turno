/**
 * Motor de ranking de Turnea. Funciones puras (sin base de datos) para poder probarlas
 * y cambiar los pesos desde administración sin reescribir el sistema.
 *
 * Cada factor devuelve un valor entre 0 y 1; el puntaje final es el promedio ponderado.
 * La distancia es el factor de mayor peso, pero NO excluye: solo ordena.
 */

export interface RankingWeights {
  distance: number;
  compatibility: number;
  availability: number;
  time: number;
  pay: number;
  relevance: number;
}

export type Slot = 'MADRUGADA' | 'MANANA' | 'TARDE' | 'NOCHE';

export interface PersonTraits {
  skills: string[];
  sectorIds: string[];
  availability?: { days?: number[]; slots?: Slot[] } | null;
}

export interface ShiftTraits {
  sectorId: string;
  requiredSkills: string[];
  startsAt: Date;
  endsAt: Date;
  amount: number;
  rateUnit: 'POR_TURNO' | 'POR_HORA';
}

export interface Factors {
  distance: number;
  compatibility: number;
  availability: number;
  time: number;
  pay: number;
  relevance: number;
}

const TZ = 'America/Bogota';

/** Día (1 = lunes … 7 = domingo) y franja horaria del inicio del turno, en hora de Colombia. */
export function localDaySlot(date: Date): { day: number; slot: Slot } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(date);
  const wd = parts.find((p) => p.type === 'weekday')!.value;
  const hour = Number(parts.find((p) => p.type === 'hour')!.value);
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(wd) + 1;
  const slot: Slot = hour < 6 ? 'MADRUGADA' : hour < 12 ? 'MANANA' : hour < 18 ? 'TARDE' : 'NOCHE';
  return { day, slot };
}

export function normalizeSkill(s: string) {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/**
 * Coincidencia entre las habilidades de la persona y las solicitadas por el turno.
 * No bloquea la postulación: la empresa ve el porcentaje y las que faltan.
 */
export function skillMatch(personSkills: string[], required: string[]): { pct: number; matched: string[]; missing: string[] } {
  if (!required.length) return { pct: 100, matched: [], missing: [] };
  const have = new Set(personSkills.map(normalizeSkill));
  const matched = required.filter((r) => have.has(normalizeSkill(r)));
  const missing = required.filter((r) => !have.has(normalizeSkill(r)));
  return { pct: Math.round((matched.length / required.length) * 100), matched, missing };
}

/** ¿La persona tiene todas las habilidades solicitadas? (informativo; ya no es requisito para aceptar) */
export function meetsSkills(personSkills: string[], required: string[]): boolean {
  if (!required.length) return true;
  const have = new Set(personSkills.map(normalizeSkill));
  return required.every((r) => have.has(normalizeSkill(r)));
}

/** Valor por hora equivalente, para comparar pagos por turno y por hora. */
export function hourlyRate(s: Pick<ShiftTraits, 'amount' | 'rateUnit' | 'startsAt' | 'endsAt'>): number {
  if (s.rateUnit === 'POR_HORA') return s.amount;
  const hours = Math.max((s.endsAt.getTime() - s.startsAt.getTime()) / 3_600_000, 0.5);
  return s.amount / hours;
}

export function computeFactors(
  person: PersonTraits,
  shift: ShiftTraits,
  distanceKm: number,
  ctx: { maxHourlyRate: number; distanceHalfKm: number; now?: Date },
): Factors {
  const now = ctx.now ?? new Date();

  const distance = ctx.distanceHalfKm / (ctx.distanceHalfKm + Math.max(distanceKm, 0));

  let compatibility = 1;
  if (shift.requiredSkills.length) {
    const have = new Set(person.skills.map(normalizeSkill));
    compatibility = shift.requiredSkills.filter((r) => have.has(normalizeSkill(r))).length / shift.requiredSkills.length;
  }

  let availability = 0.5; // sin disponibilidad declarada: neutro
  const days = person.availability?.days ?? [];
  const slots = person.availability?.slots ?? [];
  if (days.length || slots.length) {
    const { day, slot } = localDaySlot(shift.startsAt);
    availability = (days.length ? (days.includes(day) ? 0.5 : 0) : 0.25) + (slots.length ? (slots.includes(slot) ? 0.5 : 0) : 0.25);
  }

  const hoursUntil = Math.max((shift.startsAt.getTime() - now.getTime()) / 3_600_000, 0);
  const time = 1 / (1 + hoursUntil / 48);

  const pay = ctx.maxHourlyRate > 0 ? Math.min(hourlyRate(shift) / ctx.maxHourlyRate, 1) : 0;

  const relevance = person.sectorIds.includes(shift.sectorId) ? 1 : 0;

  return { distance, compatibility, availability, time, pay, relevance };
}

export function score(f: Factors, w: RankingWeights): number {
  const keys = Object.keys(w) as (keyof RankingWeights)[];
  const total = keys.reduce((a, k) => a + Math.max(w[k], 0), 0) || 1;
  return keys.reduce((a, k) => a + Math.max(w[k], 0) * f[k], 0) / total;
}

/**
 * Expansión progresiva del radio sobre una lista ORDENADA por distancia.
 * Devuelve el menor radio con suficientes resultados. Si ni el radio máximo alcanza,
 * se incluyen además los más cercanos fuera del radio máximo hasta completar el objetivo:
 * la distancia ordena, no excluye.
 */
export function expandRadius<T extends { distanceKm: number }>(
  sorted: T[],
  radiiKm: number[],
  maxRadiusKm: number,
  target: number,
): { items: (T & { outsideMaxRadius: boolean })[]; radiusKm: number; steps: { radiusKm: number; count: number }[]; reachedTarget: boolean } {
  const radii = [...new Set([...radiiKm.filter((r) => r < maxRadiusKm), maxRadiusKm])].sort((a, b) => a - b);
  const steps: { radiusKm: number; count: number }[] = [];
  for (const r of radii) {
    const count = sorted.filter((x) => x.distanceKm <= r).length;
    steps.push({ radiusKm: r, count });
    if (count >= target) {
      return {
        items: sorted.filter((x) => x.distanceKm <= r).map((x) => ({ ...x, outsideMaxRadius: false })),
        radiusKm: r,
        steps,
        reachedTarget: true,
      };
    }
  }
  const inside = sorted.filter((x) => x.distanceKm <= maxRadiusKm);
  const beyond = sorted.filter((x) => x.distanceKm > maxRadiusKm).slice(0, Math.max(target - inside.length, 0));
  return {
    items: [...inside.map((x) => ({ ...x, outsideMaxRadius: false })), ...beyond.map((x) => ({ ...x, outsideMaxRadius: true }))],
    radiusKm: maxRadiusKm,
    steps,
    reachedTarget: inside.length + beyond.length >= target,
  };
}
