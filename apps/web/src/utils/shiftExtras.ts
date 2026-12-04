import type { Sizes, UniformItem } from '../types/shift';

/** Prendas de dotación, con la talla del perfil que les corresponde. */
export const UNIFORM_ITEMS: { value: UniformItem; label: string; size: keyof Sizes }[] = [
  { value: 'CAMISA', label: 'Camiseta / camisa', size: 'camisa' },
  { value: 'PANTALON', label: 'Pantalón', size: 'pantalon' },
  { value: 'GORRA', label: 'Gorra', size: 'gorra' },
  { value: 'CALZADO', label: 'Zapatos / botas', size: 'calzado' },
  { value: 'CHALECO', label: 'Chaleco / chaqueta', size: 'chaleco' },
];

export const uniformLabel = (items: UniformItem[]) => UNIFORM_ITEMS.filter((u) => items.includes(u.value)).map((u) => u.label).join(', ');

/** Tallas relevantes para las prendas que entrega el turno (ej. "Camisa M · Zapatos 40"). */
export function sizesFor(sizes: Sizes | null, items: UniformItem[]) {
  if (!sizes) return null;
  const parts = UNIFORM_ITEMS.filter((u) => items.includes(u.value)).map((u) => `${u.label.split(' /')[0]} ${sizes[u.size] ?? '—'}`);
  if (sizes.estaturaCm) parts.push(`${sizes.estaturaCm} cm`);
  return parts.join(' · ');
}

export const isUniformBenefit = (name: string) => /uniforme|dotaci/i.test(name);
export const isFoodBenefit = (name: string) => /aliment/i.test(name);

/** Ubicación actual del dispositivo, si la persona la comparte. Nunca bloquea: si falla, null. */
export function currentPosition(timeoutMs = 8000): Promise<{ lat: number; lng: number } | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}

/** "en 25 min", "en 2 h 10 min" o null si ya pasó. */
export function startsIn(iso: string, now = Date.now()) {
  const min = Math.round((new Date(iso).getTime() - now) / 60_000);
  if (min <= 0) return null;
  if (min < 60) return `en ${min} min`;
  const h = Math.floor(min / 60);
  return `en ${h} h${min % 60 ? ` ${min % 60} min` : ''}`;
}
