const UNIDADES = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
const ESPECIALES = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE'];
const VEINTIS = ['VEINTE', 'VEINTIÚN', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
const DECENAS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const CENTENAS = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

function upTo99(n: number): string {
  if (n < 10) return UNIDADES[n];
  if (n < 20) return ESPECIALES[n - 10];
  if (n < 30) return VEINTIS[n - 20];
  const d = Math.floor(n / 10);
  const u = n % 10;
  return u ? `${DECENAS[d]} Y ${UNIDADES[u]}` : DECENAS[d];
}

function upTo999(n: number): string {
  if (n === 100) return 'CIEN';
  const c = Math.floor(n / 100);
  const rest = n % 100;
  return [CENTENAS[c], rest ? upTo99(rest) : ''].filter(Boolean).join(' ');
}

function upTo999999(n: number): string {
  const miles = Math.floor(n / 1000);
  const rest = n % 1000;
  const head = miles === 0 ? '' : miles === 1 ? 'MIL' : `${upTo999(miles)} MIL`;
  return [head, rest ? upTo999(rest) : ''].filter(Boolean).join(' ');
}

/** Número entero en letras (español de Colombia), en mayúsculas: 140000 → "CIENTO CUARENTA MIL". */
export function numberToWords(value: number): string {
  const n = Math.floor(Math.abs(value));
  if (n === 0) return 'CERO';
  const millones = Math.floor(n / 1_000_000);
  const rest = n % 1_000_000;
  const head = millones === 0 ? '' : millones === 1 ? 'UN MILLÓN' : `${upTo999999(millones)} MILLONES`;
  return [head, rest ? upTo999999(rest) : ''].filter(Boolean).join(' ');
}

/** Valor en pesos para documentos: "CIENTO CUARENTA MIL PESOS M/CTE". */
export function pesosInWords(value: number): string {
  const n = Math.floor(Math.abs(value));
  // "Un millón de pesos", "dos millones de pesos"
  const de = n >= 1_000_000 && n % 1_000_000 === 0 ? ' DE' : '';
  return `${numberToWords(n)}${de} PESOS M/CTE`;
}
