const money = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit' });
const dateTimeFmt = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

export const formatMoney = (v: number | string) => money.format(Number(v));
export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatTime = (iso: string) => timeFmt.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));

/** Distancia aproximada: nunca se muestran coordenadas, solo la distancia redondeada. */
export function formatDistance(km: number | null | undefined): string {
  if (km === null || km === undefined) return 'Distancia no disponible';
  if (km < 1) return 'A menos de 1 km';
  if (km < 10) return `A ${km.toFixed(1).replace('.', ',')} km`;
  return `A ${Math.round(km)} km`;
}

export function hoursBetween(a: string, b: string) {
  return (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000;
}

/** Día de la semana, número y mes por separado, para la hoja de calendario de cada turno. */
export function dateParts(iso: string) {
  const get = (type: string) => dateFmt.formatToParts(new Date(iso)).find((p) => p.type === type)?.value.replace('.', '') ?? '';
  return { weekday: get('weekday'), day: get('day'), month: get('month') };
}
