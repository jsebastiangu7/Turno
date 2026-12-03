/**
 * Validación MIME por firma binaria ("magic bytes"): no se confía en la extensión
 * ni en el Content-Type que envía el navegador.
 */
const SIGNATURES: { mime: string; bytes: number[] }[] = [
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  {
    mime: 'image/png',
    bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  },
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
];

export function detectMime(buf: Buffer): string | null {
  for (const sig of SIGNATURES) {
    if (
      buf.length >= sig.bytes.length &&
      sig.bytes.every((b, i) => buf[i] === b)
    )
      return sig.mime;
  }
  // WEBP: "RIFF"....“WEBP”
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export const EXTENSION: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};
