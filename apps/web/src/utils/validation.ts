import { z } from 'zod';

export const passwordSchema = z
  .string()
  .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/, 'Mínimo 8 caracteres, con mayúscula, minúscula y número');
export const phoneSchema = z.string().trim().regex(/^\+?[0-9 ]{7,20}$/, 'Teléfono inválido');
export const docNumberSchema = z.string().trim().regex(/^[A-Za-z0-9]{5,20}$/, 'Número de documento inválido');
export const latLngSchema = z.object({ lat: z.number(), lng: z.number() }, { error: 'Marca la ubicación en el mapa' });

export const DOCUMENT_TYPES = [
  { value: 'CC', label: 'Cédula de ciudadanía' },
  { value: 'CE', label: 'Cédula de extranjería' },
  { value: 'PPT', label: 'Permiso por Protección Temporal' },
  { value: 'PASAPORTE', label: 'Pasaporte' },
];

export function isAdult(dateStr: string, minAge = 18) {
  const b = new Date(dateStr);
  if (Number.isNaN(b.getTime())) return false;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age >= minAge && age <= 100;
}
