import { computeFactors, expandRadius, localDaySlot, meetsSkills, score, skillMatch, type RankingWeights } from './ranking.js';

const W: RankingWeights = { distance: 0.45, compatibility: 0.2, availability: 0.1, time: 0.1, pay: 0.1, relevance: 0.05 };
const shift = {
  sectorId: 's1',
  requiredSkills: [],
  startsAt: new Date('2027-01-08T23:00:00Z'), // viernes 6 p. m. en Bogotá
  endsAt: new Date('2027-01-09T05:00:00Z'),
  amount: 120000,
  rateUnit: 'POR_TURNO' as const,
};
const person = { skills: [], sectorIds: [], availability: null };
const ctx = { maxHourlyRate: 20000, distanceHalfKm: 3, now: new Date('2027-01-07T12:00:00Z') };

describe('Motor de ranking', () => {
  it('ordena por distancia cuando todo lo demás es igual (A→B→C→D→E→F)', () => {
    const km = { A: 0.8, B: 1.2, C: 2.4, D: 4.1, E: 7.8, F: 12 };
    const ranked = Object.entries(km)
      .map(([name, d]) => ({ name, s: score(computeFactors(person, shift, d, ctx), W) }))
      .sort((a, b) => b.s - a.s)
      .map((x) => x.name);
    expect(ranked).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('la distancia pesa más que el sector, pero no es el único criterio', () => {
    const near = score(computeFactors(person, shift, 1, ctx), W);
    const farButRelevant = score(computeFactors({ ...person, sectorIds: ['s1'] }, shift, 8, ctx), W);
    expect(near).toBeGreaterThan(farButRelevant);
    const nearRelevant = score(computeFactors({ ...person, sectorIds: ['s1'] }, shift, 1, ctx), W);
    expect(nearRelevant).toBeGreaterThan(near);
  });

  it('los pesos son configurables: con distancia en 0, manda la remuneración', () => {
    const cheapNear = score(computeFactors(person, { ...shift, amount: 60000 }, 0.5, ctx), { ...W, distance: 0 });
    const richFar = score(computeFactors(person, { ...shift, amount: 120000 }, 15, ctx), { ...W, distance: 0 });
    expect(richFar).toBeGreaterThan(cheapNear);
  });

  it('calcula día y franja en hora de Colombia', () => {
    expect(localDaySlot(new Date('2027-01-08T23:00:00Z'))).toEqual({ day: 5, slot: 'NOCHE' });
    expect(localDaySlot(new Date('2027-01-09T13:00:00Z'))).toEqual({ day: 6, slot: 'MANANA' });
  });

  it('disponibilidad coincidente suma', () => {
    const f1 = computeFactors({ ...person, availability: { days: [5], slots: ['NOCHE'] } }, shift, 1, ctx);
    const f2 = computeFactors({ ...person, availability: { days: [1], slots: ['MANANA'] } }, shift, 1, ctx);
    expect(f1.availability).toBe(1);
    expect(f2.availability).toBe(0);
  });

  it('habilidades: coincidencia sin tildes ni mayúsculas', () => {
    expect(meetsSkills(['Bartender', 'Servicio a la mesa'], ['bartender'])).toBe(true);
    expect(meetsSkills(['logistica'], ['Logística', 'Montaje'])).toBe(false);
  });
});

describe('Expansión progresiva del radio', () => {
  // Ejemplo del documento: 1 km → 3, 3 km → 7, 5 km → 12 (turno de 10 personas)
  const people = [0.3, 0.5, 0.9, 1.5, 2, 2.5, 2.9, 3.5, 3.8, 4.2, 4.5, 4.9, 8, 15, 60].map((d, i) => ({ id: i, distanceKm: d }));

  it('amplía hasta encontrar suficientes candidatos y conserva todos los de ese radio', () => {
    const r = expandRadius(people, [1, 3, 5, 10, 20], 50, 10);
    expect(r.steps).toEqual([
      { radiusKm: 1, count: 3 },
      { radiusKm: 3, count: 7 },
      { radiusKm: 5, count: 12 },
    ]);
    expect(r.radiusKm).toBe(5);
    expect(r.items).toHaveLength(12);
    expect(r.reachedTarget).toBe(true);
  });

  it('si con el radio máximo no alcanza, incluye a los más cercanos de afuera (la distancia no excluye)', () => {
    const r = expandRadius(people, [1, 3, 5], 10, 15);
    expect(r.radiusKm).toBe(10);
    expect(r.items).toHaveLength(15);
    expect(r.items.filter((x) => x.outsideMaxRadius).map((x) => x.distanceKm)).toEqual([15, 60]);
  });

  it('no amplía si el radio inicial ya basta', () => {
    const r = expandRadius(people, [1, 3, 5], 50, 2);
    expect(r.radiusKm).toBe(1);
    expect(r.items).toHaveLength(3);
  });

  it('coincidencia parcial de habilidades: porcentaje y faltantes, sin importar tildes ni mayúsculas', () => {
    expect(skillMatch(['bartender', 'logistica'], ['Bartender', 'Logística', 'Inglés'])).toEqual({ pct: 67, matched: ['Bartender', 'Logística'], missing: ['Inglés'] });
    expect(skillMatch([], [])).toEqual({ pct: 100, matched: [], missing: [] });
    expect(skillMatch([], ['Cocina']).pct).toBe(0);
  });
});
