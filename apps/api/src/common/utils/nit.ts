/** Dígito de verificación del NIT colombiano (algoritmo DIAN, módulo 11). */
const PRIMES = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

export function nitCheckDigit(nit: string): number {
  const digits = nit.replace(/\D/g, '');
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    sum += Number(digits[digits.length - 1 - i]) * PRIMES[i];
  }
  const r = sum % 11;
  return r > 1 ? 11 - r : r;
}

export function isValidNit(nit: string, dv: string): boolean {
  const digits = nit.replace(/\D/g, '');
  if (digits.length < 6 || digits.length > 15) return false;
  return nitCheckDigit(digits) === Number(dv);
}
