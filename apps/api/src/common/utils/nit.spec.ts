import { isValidNit, nitCheckDigit } from './nit.js';

describe('NIT', () => {
  it('calcula el dígito de verificación (DIAN)', () => {
    expect(nitCheckDigit('900373913')).toBe(4);
    expect(nitCheckDigit('800197268')).toBe(4); // NIT de la DIAN
  });
  it('valida NIT + DV', () => {
    expect(isValidNit('800197268', '4')).toBe(true);
    expect(isValidNit('800197268', '5')).toBe(false);
  });
});
