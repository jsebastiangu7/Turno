const PRIMES = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

/** Dígito de verificación del NIT (DIAN). El backend lo valida de nuevo. */
export function nitCheckDigit(nit: string): number | null {
  const d = nit.replace(/\D/g, '');
  if (d.length < 6 || d.length > 15) return null;
  let sum = 0;
  for (let i = 0; i < d.length; i++) sum += Number(d[d.length - 1 - i]) * PRIMES[i];
  const r = sum % 11;
  return r > 1 ? 11 - r : r;
}
