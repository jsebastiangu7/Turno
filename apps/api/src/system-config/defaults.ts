/**
 * Parámetros del sistema por defecto. Se guardan en SystemConfiguration y se
 * modifican desde el panel administrativo: nada de esto queda fijo en el código.
 */
export const CONFIG_DEFAULTS = {
  /** Radios progresivos (km) para la expansión del motor de proximidad. */
  'matching.radiiKm': [1, 3, 5, 10, 20],
  /** Radio máximo (km) del motor de proximidad. */
  'matching.maxRadiusKm': 50,
  /** Candidatos objetivo por cupo disponible antes de dejar de ampliar el radio. */
  'matching.candidatesPerSlot': 1,
  /** Turnos mínimos que debe ver una persona en su feed antes de dejar de ampliar el radio. */
  'matching.minFeedResults': 10,
  /** Pesos del ranking (se normalizan). La distancia es el factor de mayor peso. */
  'ranking.weights': {
    distance: 0.45,
    compatibility: 0.2,
    availability: 0.1,
    time: 0.1,
    pay: 0.1,
    relevance: 0.05,
  },
  /** Distancia (km) a la que el puntaje de proximidad cae a la mitad. */
  'ranking.distanceHalfKm': 3,
  /** Segundos que debe esperar quien canceló un turno para volver a tomarlo. */
  'hiring.rejoinCooldownSeconds': 15,
  /** Minutos antes del inicio en que se avisa que el turno está próximo a iniciar. */
  'attendance.reminderMinutes': 60,
  /** Minutos antes del inicio desde los que se puede marcar la llegada. */
  'attendance.checkInEarlyMinutes': 60,
} as const;

export type ConfigKey = keyof typeof CONFIG_DEFAULTS;

export const CONFIG_DESCRIPTIONS: Record<ConfigKey, string> = {
  'matching.radiiKm':
    'Radios progresivos de búsqueda (km), en orden ascendente',
  'matching.maxRadiusKm': 'Radio máximo de búsqueda (km)',
  'matching.candidatesPerSlot':
    'Candidatos buscados por cada cupo disponible antes de dejar de ampliar el radio',
  'matching.minFeedResults':
    'Turnos mínimos en el feed de una persona antes de dejar de ampliar el radio',
  'ranking.weights':
    'Pesos de los factores del ranking (distancia, compatibilidad, disponibilidad, fecha, pago, relevancia)',
  'ranking.distanceHalfKm':
    'Distancia (km) a la que el puntaje de proximidad cae a la mitad',
  'hiring.rejoinCooldownSeconds':
    'Segundos que debe esperar una persona que canceló un turno para volver a tomarlo',
  'attendance.reminderMinutes':
    'Minutos antes del inicio en que se avisa a la persona y a la empresa que el turno está próximo',
  'attendance.checkInEarlyMinutes':
    'Minutos antes del inicio desde los que se puede marcar la llegada',
};
