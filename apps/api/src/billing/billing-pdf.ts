import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { pesosInWords } from './amount-words.js';

export interface BillingPdfData {
  number: number;
  city: string;
  issuedAt: Date;
  company: { legalName: string; nit: string; verificationDigit: string };
  person: { fullName: string; documentType: string; documentNumber: string; phone: string; address: string; city: string };
  shift: { title: string; startsAt: Date; endsAt: Date; place: string; rateUnit: 'POR_TURNO' | 'POR_HORA' };
  agreedAmount: number;
  hours: number;
  amount: number;
  signaturePng: Buffer;
  signedAt: Date;
}

const TZ = 'America/Bogota';
const longDate = (d: Date) => d.toLocaleDateString('es-CO', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' });
const hour = (d: Date) => d.toLocaleTimeString('es-CO', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const dateTime = (d: Date) => `${longDate(d)}, ${hour(d)}`;
const money = (v: number) => `$ ${Math.round(v).toLocaleString('es-CO')}`;
const BRAND = rgb(0x03 / 255, 0x3f / 255, 0x73 / 255);
const MUTED = rgb(0.38, 0.4, 0.45);

/** Las fuentes estándar del PDF usan WinAnsi: se reemplazan los caracteres que no puede dibujar. */
function safe(text: string) {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u202F|\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\u00A1-\u00FF]/g, '');
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of safe(text).split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** Genera el PDF de la cuenta de cobro con la firma que hizo la persona. */
export async function buildBillingPdf(d: BillingPdfData): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Cuenta de cobro No. ${d.number}`);
  pdf.setAuthor(d.person.fullName);
  pdf.setCreator('Turnea');
  const page: PDFPage = pdf.addPage([595.28, 841.89]); // A4
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const left = 60;
  const width = 595.28 - left * 2;
  let y = 780;

  const text = (t: string, opts: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; gap?: number } = {}) => {
    const font = opts.font ?? regular;
    const size = opts.size ?? 11;
    for (const line of wrap(t, font, size, width)) {
      page.drawText(line, { x: left, y, size, font, color: opts.color ?? rgb(0.1, 0.1, 0.12) });
      y -= size * 1.45;
    }
    y -= opts.gap ?? 8;
  };

  page.drawRectangle({ x: 0, y: 821.89, width: 595.28, height: 20, color: BRAND });
  text(`CUENTA DE COBRO No. ${String(d.number).padStart(6, '0')}`, { font: bold, size: 16, color: BRAND, gap: 14 });
  text(`${d.city}, ${longDate(d.issuedAt)}`, { gap: 18 });

  text(d.company.legalName.toUpperCase(), { font: bold, gap: 0 });
  text(`NIT ${d.company.nit}-${d.company.verificationDigit}`, { gap: 18 });

  text('DEBE A:', { font: bold, gap: 4 });
  text(d.person.fullName.toUpperCase(), { font: bold, gap: 0 });
  text(`${d.person.documentType} ${d.person.documentNumber}`, { gap: 18 });

  text('LA SUMA DE:', { font: bold, gap: 4 });
  text(`${pesosInWords(d.amount)} (${money(d.amount)})`, { gap: 18 });

  text('POR CONCEPTO DE:', { font: bold, gap: 4 });
  const when = `el ${longDate(d.shift.startsAt)}, de ${hour(d.shift.startsAt)} a ${hour(d.shift.endsAt)}`;
  text(`Prestación de servicios personales en el turno "${d.shift.title}", realizado ${when}, en ${d.shift.place}.`, { gap: 4 });
  if (d.shift.rateUnit === 'POR_HORA') {
    text(`Valor pactado: ${money(d.agreedAmount)} por hora x ${d.hours.toLocaleString('es-CO', { maximumFractionDigits: 2 })} horas.`, { color: MUTED, size: 10 });
  }
  y -= 24;

  text('Atentamente,', { gap: 6 });
  const sig = await pdf.embedPng(d.signaturePng);
  const scale = Math.min(200 / sig.width, 70 / sig.height, 1);
  page.drawImage(sig, { x: left, y: y - sig.height * scale, width: sig.width * scale, height: sig.height * scale });
  y -= Math.max(sig.height * scale, 40) + 6;
  page.drawLine({ start: { x: left, y }, end: { x: left + 220, y }, thickness: 0.8, color: MUTED });
  y -= 16;
  text(d.person.fullName, { font: bold, gap: 0 });
  text(`${d.person.documentType} ${d.person.documentNumber}`, { gap: 0 });
  text(`Teléfono: ${d.person.phone}`, { gap: 0 });
  text(`Dirección: ${d.person.address}, ${d.person.city}`, { gap: 0 });

  y = 70;
  text(
    `Firmado electrónicamente en Turnea por ${d.person.fullName} el ${dateTime(d.signedAt)}\n` +
      'Turnea es una plataforma tecnológica que conecta empresas y personas; no es empleador ni parte de esta obligación de pago.',
    { size: 8, color: MUTED },
  );

  return Buffer.from(await pdf.save());
}
