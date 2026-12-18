import { describe, expect, it } from 'vitest';
import { numberToWords, pesosInWords } from './amount-words.js';

describe('numberToWords', () => {
  it.each([
    [0, 'CERO'],
    [1, 'UN'],
    [16, 'DIECISÉIS'],
    [21, 'VEINTIÚN'],
    [45, 'CUARENTA Y CINCO'],
    [100, 'CIEN'],
    [101, 'CIENTO UN'],
    [1000, 'MIL'],
    [21000, 'VEINTIÚN MIL'],
    [140000, 'CIENTO CUARENTA MIL'],
    [85500, 'OCHENTA Y CINCO MIL QUINIENTOS'],
    [1_000_000, 'UN MILLÓN'],
    [2_350_000, 'DOS MILLONES TRESCIENTOS CINCUENTA MIL'],
  ])('%i → %s', (n, words) => expect(numberToWords(n)).toBe(words));

  it('agrega "de" en millones exactos', () => {
    expect(pesosInWords(3_000_000)).toBe('TRES MILLONES DE PESOS M/CTE');
    expect(pesosInWords(140000)).toBe('CIENTO CUARENTA MIL PESOS M/CTE');
  });
});
