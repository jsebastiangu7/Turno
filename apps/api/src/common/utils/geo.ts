import { Prisma } from '@prisma/client';

export interface LatLng {
  lat: number;
  lng: number;
}

/** Punto PostGIS (geography, SRID 4326). Ojo: PostGIS recibe (longitud, latitud). */
export function pointSql({ lat, lng }: LatLng): Prisma.Sql {
  return Prisma.sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography`;
}

/**
 * Distancia aproximada para mostrar: nunca se exponen coordenadas,
 * solo kilómetros redondeados a 0,1 km (o a 1 km si supera 10 km).
 */
export function approxKm(meters: number | null | undefined): number | null {
  if (meters === null || meters === undefined) return null;
  const km = meters / 1000;
  return km >= 10 ? Math.round(km) : Math.round(km * 10) / 10;
}
