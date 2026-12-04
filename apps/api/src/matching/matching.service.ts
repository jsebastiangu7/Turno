import { Injectable } from '@nestjs/common';
import { Prisma, ShiftStatus, ValidationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { SystemConfigService } from '../system-config/system-config.service.js';
import { approxKm } from '../common/utils/geo.js';
import { computeFactors, expandRadius, hourlyRate, meetsSkills, score, skillMatch, type PersonTraits, type RankingWeights, type ShiftTraits, type Slot } from './ranking.js';

export const OPEN_STATUSES: ShiftStatus[] = [ShiftStatus.PUBLICADO, ShiftStatus.ABIERTO];

export interface ShiftFilters {
  sectorId?: string;
  paymentType?: string;
  from?: Date;
  to?: Date;
  minAmount?: number;
  maxKm?: number;
  q?: string;
}

interface DistanceRow {
  id: string;
  meters: number | null;
}

/**
 * Motor de proximidad. Las distancias se calculan SIEMPRE en PostgreSQL/PostGIS
 * (ST_Distance sobre geography, orden KNN `<->` con índice GIST). Nunca se envían
 * coordenadas al cliente ni se calculan distancias en el frontend.
 */
@Injectable()
export class MatchingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
  ) {}

  async settings() {
    const [radiiKm, maxRadiusKm, candidatesPerSlot, minFeedResults, weights, distanceHalfKm] = await Promise.all([
      this.config.get('matching.radiiKm'),
      this.config.get('matching.maxRadiusKm'),
      this.config.get('matching.candidatesPerSlot'),
      this.config.get('matching.minFeedResults'),
      this.config.get('ranking.weights'),
      this.config.get('ranking.distanceHalfKm'),
    ]);
    return { radiiKm, maxRadiusKm, candidatesPerSlot, minFeedResults, weights: weights as RankingWeights, distanceHalfKm };
  }

  /** Turnos abiertos y futuros, ordenados por cercanía a la persona (sin radio límite salvo maxKm explícito). */
  async shiftsByDistance(personId: string, f: ShiftFilters, limit: number): Promise<DistanceRow[]> {
    const conds: Prisma.Sql[] = [
      Prisma.sql`s.status IN ('PUBLICADO','ABIERTO')`,
      Prisma.sql`s.starts_at > now()`,
      Prisma.sql`s.filled_slots < s.required_slots`,
    ];
    if (f.sectorId) conds.push(Prisma.sql`s.sector_id = ${f.sectorId}::uuid`);
    if (f.paymentType) conds.push(Prisma.sql`s.payment_type = ${f.paymentType}::"PaymentType"`);
    if (f.from) conds.push(Prisma.sql`s.starts_at >= ${f.from}`);
    if (f.to) conds.push(Prisma.sql`s.starts_at <= ${f.to}`);
    if (f.minAmount) conds.push(Prisma.sql`s.amount >= ${f.minAmount}`);
    if (f.q) conds.push(Prisma.sql`(s.title ILIKE ${'%' + f.q + '%'} OR s.description ILIKE ${'%' + f.q + '%'})`);
    if (f.maxKm) conds.push(Prisma.sql`p.location IS NOT NULL AND ST_DWithin(s.location, p.location, ${f.maxKm * 1000})`);
    const where = Prisma.join(conds, ' AND ');
    return this.prisma.$queryRaw<DistanceRow[]>`
      SELECT s.id, CASE WHEN p.location IS NULL THEN NULL ELSE ST_Distance(s.location, p.location) END AS meters
      FROM shifts s CROSS JOIN person_profiles p
      WHERE p.id = ${personId}::uuid AND ${where}
      ORDER BY CASE WHEN p.location IS NULL THEN NULL ELSE s.location <-> p.location END NULLS LAST, s.starts_at
      LIMIT ${limit}`;
  }

  /** Personas elegibles para un turno, ordenadas por cercanía a la UBICACIÓN DEL TURNO. */
  async eligiblePersonsByDistance(shiftId: string, limit: number): Promise<DistanceRow[]> {
    return this.prisma.$queryRaw<DistanceRow[]>`
      SELECT p.id, ST_Distance(p.location, s.location) AS meters
      FROM shifts s
      JOIN person_profiles p ON p.location IS NOT NULL AND p.location_consent
      JOIN users u ON u.id = p.user_id AND u.is_active
      WHERE s.id = ${shiftId}::uuid
        AND p.validation_status = ${ValidationStatus.VALIDADO}::"ValidationStatus"
        AND (s.min_age IS NULL OR p.birth_date <= ((s.starts_at AT TIME ZONE 'America/Bogota')::date - make_interval(years => s.min_age)))
        AND NOT EXISTS (SELECT 1 FROM shift_assignments a WHERE a.shift_id = s.id AND a.person_id = p.id AND a.status <> 'CANCELADA')
        AND NOT EXISTS (
          SELECT 1 FROM shift_assignments a JOIN shifts s2 ON s2.id = a.shift_id
          WHERE a.person_id = p.id AND a.status IN ('CONFIRMADA','EN_CURSO')
            AND s2.starts_at < s.ends_at AND s2.ends_at > s.starts_at)
      ORDER BY p.location <-> s.location
      LIMIT ${limit}`;
  }

  toPersonTraits(p: { skills: string[]; availability: Prisma.JsonValue; sectors: { sectorId: string }[] }): PersonTraits {
    const a = (p.availability ?? {}) as { days?: number[]; slots?: Slot[] };
    return { skills: p.skills, sectorIds: p.sectors.map((s) => s.sectorId), availability: { days: a.days ?? [], slots: a.slots ?? [] } };
  }

  toShiftTraits(s: { sectorId: string; requiredSkills: string[]; startsAt: Date; endsAt: Date; amount: Prisma.Decimal | number; rateUnit: 'POR_TURNO' | 'POR_HORA' }): ShiftTraits {
    return { sectorId: s.sectorId, requiredSkills: s.requiredSkills, startsAt: s.startsAt, endsAt: s.endsAt, amount: Number(s.amount), rateUnit: s.rateUnit };
  }

  rank<T>(
    items: T[],
    get: (t: T) => { person: PersonTraits; shift: ShiftTraits; distanceKm: number | null },
    settings: { weights: RankingWeights; distanceHalfKm: number },
  ) {
    const maxHourlyRate = Math.max(...items.map((i) => hourlyRate(get(i).shift)), 0);
    return items
      .map((item) => {
        const { person, shift, distanceKm } = get(item);
        // Sin ubicación conocida se asume una distancia alta (queda al final, sin excluir)
        const factors = computeFactors(person, shift, distanceKm ?? 999, { maxHourlyRate, distanceHalfKm: settings.distanceHalfKm });
        return { item, factors, score: Math.round(score(factors, settings.weights) * 1000) / 1000 };
      })
      .sort((a, b) => b.score - a.score);
  }

  meetsSkills = meetsSkills;
  skillMatch = skillMatch;
  expandRadius = expandRadius;
  approxKm = approxKm;
}
