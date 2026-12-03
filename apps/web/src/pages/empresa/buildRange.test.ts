import { describe, expect, it } from 'vitest';
import { buildRange } from './ShiftFormPage';

describe('buildRange', () => {
  it('calcula la duración en el mismo día', () => {
    const r = buildRange('2027-01-15', '08:00', '14:30')!;
    expect(r.hours).toBe(6.5);
  });
  it('si la hora final es menor, el turno termina al día siguiente', () => {
    const r = buildRange('2027-01-15', '18:00', '02:00')!;
    expect(r.hours).toBe(8);
    expect(r.endsAt.getDate()).toBe(16);
  });
  it('devuelve null si faltan datos', () => {
    expect(buildRange('', '08:00', '10:00')).toBeNull();
  });
});
