import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AssignmentStatus, CounterOfferStatus, Prisma, Role, ShiftStatus, ValidationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { MatchingService, OPEN_STATUSES } from '../matching/matching.service.js';
import { approxKm } from '../common/utils/geo.js';
import { SystemConfigService } from '../system-config/system-config.service.js';
import type { AuthUser } from '../common/decorators/current-user.decorator.js';
import type { RequestMeta } from '../common/decorators/request-meta.decorator.js';
import type { AdminShiftsQueryDto, CreateShiftDto, MyShiftsQueryDto, SearchShiftsDto, ShiftLocationDto, UpdateShiftDto } from './dto/shift.dto.js';

const MIN_LEAD_MINUTES = 30;

/** Datos de una persona que ve la empresa en su turno (las tallas y alergias se filtran según el turno). */
const COMPANY_PERSON_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  occupation: true,
  ratingAvg: true,
  ratingCount: true,
  skills: true,
  sizes: true,
  dietaryNotes: true,
} satisfies Prisma.PersonProfileSelect;
const MAX_DURATION_HOURS = 24;

export const SHIFT_INCLUDE = {
  sector: { select: { id: true, name: true } },
  benefits: { select: { benefit: { select: { id: true, name: true } } } },
  company: { select: { id: true, tradeName: true, ratingAvg: true, ratingCount: true, city: true } },
} satisfies Prisma.ShiftInclude;

type ShiftWithRelations = Prisma.ShiftGetPayload<{ include: typeof SHIFT_INCLUDE }>;

/** ¿El turno ofrece alimentación? (beneficio del catálogo o detalle escrito por la empresa) */
export function offersFood(s: { foodDetails: string | null; benefits: { benefit: { name: string } }[] }) {
  return !!s.foodDetails || s.benefits.some((b) => /aliment/i.test(b.benefit.name));
}

/** Vista pública de un turno: sin coordenadas; la dirección exacta solo para participantes. */
export function presentShift(s: ShiftWithRelations, opts: { showAddress: boolean; distanceMeters?: number | null }) {
  return {
    id: s.id,
    title: s.title,
    description: s.description,
    status: s.status,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
    paymentType: s.paymentType,
    rateUnit: s.rateUnit,
    amount: Number(s.amount),
    currency: s.currency,
    requirements: s.requirements,
    requiredSkills: s.requiredSkills,
    minAge: s.minAge,
    uniformItems: s.uniformItems,
    uniformReturnable: s.uniformReturnable,
    foodDetails: s.foodDetails,
    requiredSlots: s.requiredSlots,
    filledSlots: s.filledSlots,
    availableSlots: Math.max(s.requiredSlots - s.filledSlots, 0),
    city: s.city,
    locationName: s.locationName,
    address: opts.showAddress ? s.address : null,
    distanceKm: opts.distanceMeters === undefined ? undefined : approxKm(opts.distanceMeters),
    sector: s.sector,
    benefits: s.benefits.map((b) => b.benefit),
    company: { ...s.company, ratingAvg: Number(s.company.ratingAvg) },
    publishedAt: s.publishedAt,
    filledAt: s.filledAt,
    startedAt: s.startedAt,
    finishedAt: s.finishedAt,
    createdAt: s.createdAt,
  };
}

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly matching: MatchingService,
    private readonly config: SystemConfigService,
  ) {}

  // ───────────────────────── Empresa ─────────────────────────

  private async companyOf(userId: string) {
    const company = await this.prisma.company.findUnique({ where: { userId } });
    if (!company) throw new ForbiddenException('Perfil de empresa no encontrado');
    return company;
  }

  private assertValidated(status: ValidationStatus) {
    if (status !== ValidationStatus.VALIDADO) {
      throw new ForbiddenException('Tu empresa debe estar validada (documentos aprobados) para publicar turnos');
    }
  }

  private validateTimes(startsAt: Date, endsAt: Date) {
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) throw new BadRequestException('Fechas inválidas');
    if (endsAt <= startsAt) throw new BadRequestException('La hora de finalización debe ser posterior al inicio');
    if (endsAt.getTime() - startsAt.getTime() > MAX_DURATION_HOURS * 3_600_000) {
      throw new BadRequestException(`Un turno no puede durar más de ${MAX_DURATION_HOURS} horas`);
    }
  }

  private assertFuture(startsAt: Date) {
    if (startsAt.getTime() < Date.now() + MIN_LEAD_MINUTES * 60_000) {
      throw new BadRequestException(`El turno debe empezar al menos ${MIN_LEAD_MINUTES} minutos después de publicarlo`);
    }
  }

  private async locationSql(companyId: string, loc: ShiftLocationDto) {
    if (loc.useCompanyLocation) {
      const [c] = await this.prisma.$queryRaw<{ address: string; city: string; has: boolean }[]>`
        SELECT address, city, location IS NOT NULL AS has FROM companies WHERE id = ${companyId}::uuid`;
      if (!c?.has) throw new BadRequestException('La empresa no tiene ubicación registrada; indica la ubicación del turno');
      return {
        address: c.address,
        city: c.city,
        point: Prisma.sql`(SELECT location FROM companies WHERE id = ${companyId}::uuid)`,
      };
    }
    return {
      address: loc.address!,
      city: loc.city!,
      point: Prisma.sql`ST_SetSRID(ST_MakePoint(${loc.lng!}, ${loc.lat!}), 4326)::geography`,
    };
  }

  private async assertCatalog(sectorId?: string, benefitIds?: string[]) {
    if (sectorId && !(await this.prisma.sector.findFirst({ where: { id: sectorId, isActive: true } }))) {
      throw new BadRequestException('Sector no válido');
    }
    if (benefitIds?.length) {
      const n = await this.prisma.benefit.count({ where: { id: { in: benefitIds }, isActive: true } });
      if (n !== new Set(benefitIds).size) throw new BadRequestException('Beneficio no válido');
    }
  }

  async create(user: AuthUser, dto: CreateShiftDto, meta: RequestMeta) {
    const company = await this.companyOf(user.id);
    const publish = dto.publish ?? true;
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    this.validateTimes(startsAt, endsAt);
    if (publish) {
      this.assertValidated(company.validationStatus);
      this.assertFuture(startsAt);
    }
    await this.assertCatalog(dto.sectorId, dto.benefitIds);
    const loc = await this.locationSql(company.id, dto.location);
    const status = publish ? ShiftStatus.PUBLICADO : ShiftStatus.BORRADOR;

    const id = await this.prisma.$transaction(async (tx) => {
      // Inserción con SQL: la ubicación es una columna PostGIS (geography)
      const [row] = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO shifts (id, company_id, sector_id, title, description, starts_at, ends_at, payment_type, rate_unit, amount,
                            requirements, required_skills, min_age, required_slots, status, location_name, address, city, location,
                            uniform_items, uniform_returnable, food_details, published_at, updated_at)
        VALUES (gen_random_uuid(), ${company.id}::uuid, ${dto.sectorId}::uuid, ${dto.title}, ${dto.description}, ${startsAt}, ${endsAt},
                ${dto.paymentType}::"PaymentType", ${dto.rateUnit ?? 'POR_TURNO'}::"RateUnit", ${dto.amount},
                ${dto.requirements ?? []}::text[], ${dto.requiredSkills ?? []}::text[], ${dto.minAge ?? null}::int, ${dto.requiredSlots},
                ${status}::"ShiftStatus", ${dto.location.locationName ?? null}, ${loc.address}, ${loc.city}, ${loc.point},
                ${dto.uniformItems ?? []}::"UniformItem"[], ${dto.uniformReturnable ?? false}, ${dto.foodDetails || null},
                ${publish ? new Date() : null}::timestamptz, now())
        RETURNING id`;
      if (dto.benefitIds?.length) {
        await tx.shiftBenefit.createMany({ data: [...new Set(dto.benefitIds)].map((benefitId) => ({ shiftId: row.id, benefitId })) });
      }
      await this.audit.log(
        {
          userId: user.id,
          action: publish ? 'SHIFT_PUBLISHED' : 'SHIFT_CREATED',
          entity: 'Shift',
          entityId: row.id,
          metadata: { requiredSlots: dto.requiredSlots, ownLocation: !dto.location.useCompanyLocation },
          meta,
        },
        tx,
      );
      return row.id;
    });
    return this.detailForCompany(user, id);
  }

  async update(user: AuthUser, id: string, dto: UpdateShiftDto, meta: RequestMeta) {
    const company = await this.companyOf(user.id);
    const shift = await this.prisma.shift.findFirst({ where: { id, companyId: company.id } });
    if (!shift) throw new NotFoundException('Turno no encontrado');
    const isDraft = shift.status === ShiftStatus.BORRADOR;
    if (!isDraft && !OPEN_STATUSES.includes(shift.status) && shift.status !== ShiftStatus.CUPO_COMPLETO) {
      throw new ConflictException('Este turno ya no se puede editar');
    }
    const draftOnly: (keyof UpdateShiftDto)[] = ['sectorId', 'startsAt', 'endsAt', 'paymentType', 'rateUnit', 'amount', 'requiredSkills', 'minAge', 'location'];
    const touched = draftOnly.filter((k) => dto[k] !== undefined);
    if (!isDraft && touched.length) {
      throw new ConflictException(`En un turno publicado no se puede cambiar: ${touched.join(', ')}. Cancélalo y publica uno nuevo.`);
    }
    await this.assertCatalog(dto.sectorId, dto.benefitIds);
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : shift.startsAt;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : shift.endsAt;
    this.validateTimes(startsAt, endsAt);

    await this.prisma.$transaction(async (tx) => {
      if (dto.requiredSlots !== undefined && dto.requiredSlots !== shift.requiredSlots) {
        // Cambio de cupos atómico: nunca por debajo de los ya ocupados; el estado se recalcula
        const rows = await tx.$executeRaw`
          UPDATE shifts SET required_slots = ${dto.requiredSlots},
            status = CASE
              WHEN status = 'BORRADOR' THEN status
              WHEN filled_slots >= ${dto.requiredSlots} THEN 'CUPO_COMPLETO'::"ShiftStatus"
              WHEN filled_slots > 0 THEN 'ABIERTO'::"ShiftStatus"
              ELSE 'PUBLICADO'::"ShiftStatus" END,
            filled_at = CASE WHEN filled_slots >= ${dto.requiredSlots} THEN COALESCE(filled_at, now()) ELSE NULL END,
            updated_at = now()
          WHERE id = ${id}::uuid AND filled_slots <= ${dto.requiredSlots}`;
        if (rows !== 1) throw new ConflictException('No puedes pedir menos personas de las que ya están confirmadas');
      }
      await tx.shift.update({
        where: { id },
        data: {
          title: dto.title,
          description: dto.description,
          requirements: dto.requirements,
          sectorId: dto.sectorId,
          startsAt: dto.startsAt ? startsAt : undefined,
          endsAt: dto.endsAt ? endsAt : undefined,
          paymentType: dto.paymentType,
          rateUnit: dto.rateUnit,
          amount: dto.amount,
          requiredSkills: dto.requiredSkills,
          minAge: dto.minAge,
          uniformItems: dto.uniformItems,
          uniformReturnable: dto.uniformReturnable,
          foodDetails: dto.foodDetails === undefined ? undefined : dto.foodDetails || null,
        },
      });
      if (dto.location) {
        const loc = await this.locationSql(company.id, dto.location);
        await tx.$executeRaw`UPDATE shifts SET address = ${loc.address}, city = ${loc.city}, location_name = ${dto.location.locationName ?? null},
                             location = ${loc.point} WHERE id = ${id}::uuid`;
      }
      if (dto.benefitIds) {
        await tx.shiftBenefit.deleteMany({ where: { shiftId: id } });
        if (dto.benefitIds.length) await tx.shiftBenefit.createMany({ data: [...new Set(dto.benefitIds)].map((benefitId) => ({ shiftId: id, benefitId })) });
      }
      await this.audit.log({ userId: user.id, action: 'SHIFT_UPDATED', entity: 'Shift', entityId: id, metadata: { fields: Object.keys(dto) }, meta }, tx);
    });
    return this.detailForCompany(user, id);
  }

  async publish(user: AuthUser, id: string, meta: RequestMeta) {
    const company = await this.companyOf(user.id);
    this.assertValidated(company.validationStatus);
    const shift = await this.prisma.shift.findFirst({ where: { id, companyId: company.id } });
    if (!shift) throw new NotFoundException('Turno no encontrado');
    this.assertFuture(shift.startsAt);
    const res = await this.prisma.shift.updateMany({
      where: { id, status: ShiftStatus.BORRADOR },
      data: { status: ShiftStatus.PUBLICADO, publishedAt: new Date() },
    });
    if (res.count !== 1) throw new ConflictException('Solo se publican turnos en borrador');
    await this.audit.log({ userId: user.id, action: 'SHIFT_PUBLISHED', entity: 'Shift', entityId: id, meta });
    return this.detailForCompany(user, id);
  }

  /** Cancelar un turno: libera a todas las personas asignadas y cierra contraofertas pendientes. */
  async cancel(user: AuthUser, id: string, reason: string | undefined, meta: RequestMeta) {
    const company = await this.companyOf(user.id);
    const affected = await this.prisma.$transaction(async (tx) => {
      const res = await tx.shift.updateMany({
        where: { id, companyId: company.id, status: { in: [ShiftStatus.BORRADOR, ShiftStatus.PUBLICADO, ShiftStatus.ABIERTO, ShiftStatus.CUPO_COMPLETO] } },
        data: { status: ShiftStatus.CANCELADO, cancelledAt: new Date() },
      });
      if (res.count !== 1) throw new ConflictException('Este turno no se puede cancelar (no existe, ya empezó o ya terminó)');
      const assignments = await tx.shiftAssignment.findMany({
        where: { shiftId: id, status: { in: [AssignmentStatus.CONFIRMADA, AssignmentStatus.EN_CURSO] } },
        select: { id: true, person: { select: { userId: true } } },
      });
      // Incluye a quien ya marcó llegada antes de la hora de inicio
      await tx.shiftAssignment.updateMany({ where: { shiftId: id, status: { in: [AssignmentStatus.CONFIRMADA, AssignmentStatus.EN_CURSO] } }, data: { status: AssignmentStatus.CANCELADA, cancelledAt: new Date() } });
      const pending = await tx.counterOffer.findMany({ where: { shiftId: id, status: CounterOfferStatus.PENDIENTE }, select: { person: { select: { userId: true } } } });
      await tx.counterOffer.updateMany({ where: { shiftId: id, status: CounterOfferStatus.PENDIENTE }, data: { status: CounterOfferStatus.RECHAZADA, decidedAt: new Date(), decidedById: user.id } });
      await this.audit.log({ userId: user.id, action: 'SHIFT_CANCELLED', entity: 'Shift', entityId: id, metadata: { reason: reason ?? null, assignmentsCancelled: assignments.length }, meta }, tx);
      return [...assignments.map((a) => a.person.userId), ...pending.map((p) => p.person.userId)];
    });
    const shift = await this.prisma.shift.findUniqueOrThrow({ where: { id } });
    for (const userId of new Set(affected)) {
      void this.notifications.notify({
        userId,
        type: 'TURNO_CANCELADO',
        title: 'Turno cancelado',
        body: `La empresa canceló el turno "${shift.title}".${reason ? ` Motivo: ${reason}` : ''}`,
        data: { shiftId: id },
        email: true,
      });
    }
    return { id, status: ShiftStatus.CANCELADO };
  }

  async mine(user: AuthUser, q: MyShiftsQueryDto) {
    const company = await this.companyOf(user.id);
    const statusByView: Record<string, ShiftStatus[] | undefined> = {
      activos: [ShiftStatus.PUBLICADO, ShiftStatus.ABIERTO, ShiftStatus.CUPO_COMPLETO, ShiftStatus.EN_CURSO, ShiftStatus.EXTENSION_SOLICITADA],
      borradores: [ShiftStatus.BORRADOR],
      finalizados: [ShiftStatus.FINALIZADO, ShiftStatus.CANCELADO],
      todos: undefined,
    };
    const statuses = statusByView[q.view ?? 'activos'];
    const where: Prisma.ShiftWhereInput = {
      companyId: company.id,
      ...(statuses ? { status: { in: statuses } } : {}),
      ...(q.q ? { title: { contains: q.q, mode: 'insensitive' } } : {}),
    };
    const [items, total, pendingOffers, summary] = await Promise.all([
      this.prisma.shift.findMany({
        where,
        include: { ...SHIFT_INCLUDE, _count: { select: { counterOffers: { where: { status: CounterOfferStatus.PENDIENTE } } } } },
        orderBy: { startsAt: q.view === 'finalizados' ? 'desc' : 'asc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.shift.count({ where }),
      this.prisma.counterOffer.count({ where: { shift: { companyId: company.id }, status: CounterOfferStatus.PENDIENTE } }),
      this.prisma.shift.aggregate({
        where: { companyId: company.id, status: { in: [ShiftStatus.PUBLICADO, ShiftStatus.ABIERTO, ShiftStatus.CUPO_COMPLETO] } },
        _sum: { requiredSlots: true, filledSlots: true },
        _count: true,
      }),
    ]);
    return {
      items: items.map((s) => ({ ...presentShift(s, { showAddress: true }), pendingCounterOffers: s._count.counterOffers })),
      total,
      page: q.page,
      pageSize: q.pageSize,
      summary: {
        activeShifts: summary._count,
        requiredSlots: summary._sum.requiredSlots ?? 0,
        filledSlots: summary._sum.filledSlots ?? 0,
        availableSlots: (summary._sum.requiredSlots ?? 0) - (summary._sum.filledSlots ?? 0),
        pendingCounterOffers: pendingOffers,
      },
    };
  }

  async detailForCompany(user: AuthUser, id: string) {
    const company = await this.companyOf(user.id);
    const s = await this.prisma.shift.findFirst({
      where: { id, companyId: company.id },
      include: {
        ...SHIFT_INCLUDE,
        assignments: {
          orderBy: { acceptedAt: 'asc' },
          select: {
            id: true,
            status: true,
            agreedAmount: true,
            acceptedAt: true,
            distanceMeters: true,
            startedAt: true,
            finishedAt: true,
            startedBy: true,
            finishedBy: true,
            checkInMeters: true,
            checkOutMeters: true,
            finalAmount: true,
            billing: { select: { id: true, status: true, paymentMethod: true } },
            person: { select: { ...COMPANY_PERSON_SELECT, phone: true, photoKey: true } },
          },
        },
        counterOffers: {
          where: { status: CounterOfferStatus.PENDIENTE },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            originalAmount: true,
            proposedAmount: true,
            message: true,
            createdAt: true,
            person: { select: COMPANY_PERSON_SELECT },
          },
        },
      },
    });
    if (!s) throw new NotFoundException('Turno no encontrado');
    // Datos sensibles mínimos: tallas solo si el turno entrega dotación; alergias solo si ofrece alimentación,
    // y nunca de personas que cancelaron.
    const showSizes = s.uniformItems.length > 0;
    const showDiet = offersFood(s);
    const personView = (p: Prisma.PersonProfileGetPayload<{ select: typeof COMPANY_PERSON_SELECT }>, active: boolean) => ({
      id: p.id,
      firstName: p.firstName,
      lastName: p.lastName,
      occupation: p.occupation,
      ratingAvg: Number(p.ratingAvg),
      ratingCount: p.ratingCount,
      skillMatch: this.matching.skillMatch(p.skills, s.requiredSkills),
      sizes: active && showSizes ? (p.sizes as Record<string, string | number>) : null,
      dietaryNotes: active && showDiet ? p.dietaryNotes : null,
    });
    const earlyMin = Number(await this.config.get('attendance.checkInEarlyMinutes'));
    return {
      ...presentShift(s, { showAddress: true }),
      checkInOpensAt: new Date(s.startsAt.getTime() - earlyMin * 60_000),
      assignments: s.assignments.map(({ person, distanceMeters, ...a }) => {
        const active = a.status !== 'CANCELADA';
        return {
          ...a,
          agreedAmount: Number(a.agreedAmount),
          finalAmount: a.finalAmount === null ? null : Number(a.finalAmount),
          distanceKm: approxKm(distanceMeters),
          person: { ...personView(person, active), phone: a.status === 'CONFIRMADA' || a.status === 'EN_CURSO' ? person.phone : null, hasPhoto: !!person.photoKey },
        };
      }),
      counterOffers: s.counterOffers.map((c) => ({ ...c, originalAmount: Number(c.originalAmount), proposedAmount: Number(c.proposedAmount), person: personView(c.person, true) })),
    };
  }

  /**
   * Candidatos para un turno: personas elegibles ordenadas por ranking, con expansión
   * progresiva del radio hasta cubrir los cupos disponibles. La distancia ordena; no excluye.
   */
  async candidates(user: AuthUser, id: string) {
    const company = await this.companyOf(user.id);
    const shift = await this.prisma.shift.findFirst({ where: { id, companyId: company.id } });
    if (!shift) throw new NotFoundException('Turno no encontrado');
    const settings = await this.matching.settings();
    const available = Math.max(shift.requiredSlots - shift.filledSlots, 0);
    const target = Math.max(Math.ceil(available * settings.candidatesPerSlot), 1);

    const rows = await this.matching.eligiblePersonsByDistance(id, 1000);
    const persons = await this.prisma.personProfile.findMany({
      where: { id: { in: rows.map((r) => r.id) } },
      select: { id: true, firstName: true, lastName: true, occupation: true, skills: true, availability: true, ratingAvg: true, ratingCount: true, photoKey: true, sectors: { select: { sectorId: true } } },
    });
    const byId = new Map(persons.map((p) => [p.id, p]));
    const eligible = rows
      .map((r) => ({ person: byId.get(r.id)!, distanceKm: (r.meters ?? 0) / 1000 }))
      .filter((r) => r.person);

    const expansion = this.matching.expandRadius(eligible, settings.radiiKm, settings.maxRadiusKm, target);
    const shiftTraits = this.matching.toShiftTraits(shift);
    const ranked = this.matching.rank(expansion.items, (c) => ({ person: this.matching.toPersonTraits(c.person), shift: shiftTraits, distanceKm: c.distanceKm }), settings);

    return {
      shiftId: id,
      requiredSlots: shift.requiredSlots,
      filledSlots: shift.filledSlots,
      availableSlots: available,
      radiusKm: expansion.radiusKm,
      expansion: expansion.steps,
      reachedTarget: expansion.reachedTarget,
      totalEligible: eligible.length,
      candidates: ranked.map(({ item, score }) => ({
        personId: item.person.id,
        name: `${item.person.firstName} ${item.person.lastName.charAt(0)}.`,
        occupation: item.person.occupation,
        skills: item.person.skills,
        skillMatch: this.matching.skillMatch(item.person.skills, shift.requiredSkills),
        ratingAvg: Number(item.person.ratingAvg),
        ratingCount: item.person.ratingCount,
        hasPhoto: !!item.person.photoKey,
        distanceKm: approxKm(item.distanceKm * 1000),
        outsideMaxRadius: item.outsideMaxRadius,
        score,
      })),
    };
  }

  // ───────────────────────── Persona ─────────────────────────

  private async personOf(userId: string) {
    const p = await this.prisma.personProfile.findUnique({
      where: { userId },
      select: { id: true, skills: true, availability: true, birthDate: true, validationStatus: true, sectors: { select: { sectorId: true } } },
    });
    if (!p) throw new ForbiddenException('Perfil de persona no encontrado');
    return p;
  }

  private async presentForPerson(personId: string, rows: { id: string; meters: number | null }[], person: Awaited<ReturnType<ShiftsService['personOf']>>) {
    const shifts = await this.prisma.shift.findMany({ where: { id: { in: rows.map((r) => r.id) } }, include: SHIFT_INCLUDE });
    const byId = new Map(shifts.map((s) => [s.id, s]));
    const assigned = new Set(
      (await this.prisma.shiftAssignment.findMany({ where: { personId, status: { not: AssignmentStatus.CANCELADA }, shiftId: { in: rows.map((r) => r.id) } }, select: { shiftId: true } })).map((a) => a.shiftId),
    );
    const pending = new Set(
      (await this.prisma.counterOffer.findMany({ where: { personId, status: CounterOfferStatus.PENDIENTE, shiftId: { in: rows.map((r) => r.id) } }, select: { shiftId: true } })).map((a) => a.shiftId),
    );
    return rows
      .filter((r) => byId.has(r.id))
      .map((r) => {
        const s = byId.get(r.id)!;
        return {
          shift: s,
          meters: r.meters,
          extra: {
            meetsRequirements: this.matching.meetsSkills(person.skills, s.requiredSkills),
            missingSkills: this.matching.skillMatch(person.skills, s.requiredSkills).missing,
            alreadyAssigned: assigned.has(s.id),
            pendingCounterOffer: pending.has(s.id),
          },
        };
      });
  }

  /** "Turnos disponibles cerca de ti": expansión progresiva del radio + ranking. */
  async nearby(user: AuthUser) {
    const person = await this.personOf(user.id);
    const settings = await this.matching.settings();
    const rows = await this.matching.shiftsByDistance(person.id, {}, 500);
    const items = await this.presentForPerson(person.id, rows, person);
    const withKm = items.map((i) => ({ ...i, distanceKm: i.meters === null ? Number.POSITIVE_INFINITY : i.meters / 1000 }));
    const expansion = this.matching.expandRadius(withKm, settings.radiiKm, settings.maxRadiusKm, settings.minFeedResults);
    const personTraits = this.matching.toPersonTraits(person);
    const ranked = this.matching.rank(
      expansion.items.filter((i) => !i.extra.alreadyAssigned),
      (i) => ({ person: personTraits, shift: this.matching.toShiftTraits(i.shift), distanceKm: Number.isFinite(i.distanceKm) ? i.distanceKm : null }),
      settings,
    );
    return {
      radiusKm: expansion.radiusKm,
      expansion: expansion.steps,
      validationStatus: person.validationStatus,
      items: ranked.map(({ item, score }) => ({ ...presentShift(item.shift, { showAddress: false, distanceMeters: item.meters }), ...item.extra, outsideMaxRadius: item.outsideMaxRadius, score })),
    };
  }

  /** Búsqueda con filtros. Sin radio límite (salvo maxKm explícito): la distancia ordena. */
  async search(user: AuthUser, q: SearchShiftsDto) {
    const person = await this.personOf(user.id);
    const settings = await this.matching.settings();
    const rows = await this.matching.shiftsByDistance(
      person.id,
      { sectorId: q.sectorId, paymentType: q.paymentType, from: q.from ? new Date(q.from) : undefined, to: q.to ? new Date(q.to) : undefined, minAmount: q.minAmount, maxKm: q.maxKm, q: q.q },
      500,
    );
    const items = await this.presentForPerson(person.id, rows, person);
    const personTraits = this.matching.toPersonTraits(person);
    let ranked = this.matching.rank(items, (i) => ({ person: personTraits, shift: this.matching.toShiftTraits(i.shift), distanceKm: i.meters === null ? null : i.meters / 1000 }), settings);
    if (q.sort === 'distancia') ranked = ranked.sort((a, b) => (a.item.meters ?? Infinity) - (b.item.meters ?? Infinity));
    if (q.sort === 'fecha') ranked = ranked.sort((a, b) => a.item.shift.startsAt.getTime() - b.item.shift.startsAt.getTime());
    if (q.sort === 'pago') ranked = ranked.sort((a, b) => Number(b.item.shift.amount) - Number(a.item.shift.amount));
    const page = ranked.slice((q.page - 1) * q.pageSize, q.page * q.pageSize);
    return {
      items: page.map(({ item, score }) => ({ ...presentShift(item.shift, { showAddress: item.extra.alreadyAssigned, distanceMeters: item.meters }), ...item.extra, score })),
      total: ranked.length,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  /** Detalle según quién consulta. Personas: sin dirección exacta salvo que estén asignadas. */
  async detail(user: AuthUser, id: string) {
    if (user.role === Role.EMPRESA) return this.detailForCompany(user, id);
    const s = await this.prisma.shift.findUnique({ where: { id }, include: SHIFT_INCLUDE });
    if (!s) throw new NotFoundException('Turno no encontrado');
    if (user.role === Role.ADMINISTRADOR) return presentShift(s, { showAddress: true });

    const person = await this.personOf(user.id);
    const assignment = await this.prisma.shiftAssignment.findUnique({ where: { shiftId_personId: { shiftId: id, personId: person.id } } });
    const visible = OPEN_STATUSES.includes(s.status) || !!assignment;
    if (!visible) throw new NotFoundException('Turno no encontrado');
    const [row] = await this.prisma.$queryRaw<{ meters: number | null }[]>`
      SELECT ST_Distance(s.location, p.location) AS meters FROM shifts s, person_profiles p
      WHERE s.id = ${id}::uuid AND p.id = ${person.id}::uuid AND p.location IS NOT NULL`;
    const offer = await this.prisma.counterOffer.findFirst({ where: { shiftId: id, personId: person.id }, orderBy: { createdAt: 'desc' } });
    const earlyMin = Number(await this.config.get('attendance.checkInEarlyMinutes'));
    return {
      checkInOpensAt: new Date(s.startsAt.getTime() - earlyMin * 60_000),
      ...presentShift(s, { showAddress: !!assignment && assignment.status !== AssignmentStatus.CANCELADA, distanceMeters: row?.meters ?? null }),
      meetsRequirements: this.matching.meetsSkills(person.skills, s.requiredSkills),
      missingSkills: this.matching.skillMatch(person.skills, s.requiredSkills).missing,
      canAccept: person.validationStatus === ValidationStatus.VALIDADO,
      validationStatus: person.validationStatus,
      myAssignment: assignment
        ? { id: assignment.id, status: assignment.status, agreedAmount: Number(assignment.agreedAmount), startedAt: assignment.startedAt, finishedAt: assignment.finishedAt }
        : null,
      myCounterOffer: offer ? { id: offer.id, status: offer.status, proposedAmount: Number(offer.proposedAmount), createdAt: offer.createdAt } : null,
    };
  }

  // ───────────────────────── Administración ─────────────────────────

  async adminList(q: AdminShiftsQueryDto) {
    const where: Prisma.ShiftWhereInput = {
      status: q.status,
      ...(q.q ? { OR: [{ title: { contains: q.q, mode: 'insensitive' } }, { company: { tradeName: { contains: q.q, mode: 'insensitive' } } }] } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.shift.findMany({ where, include: SHIFT_INCLUDE, orderBy: { startsAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.shift.count({ where }),
    ]);
    return { items: items.map((s) => presentShift(s, { showAddress: true })), total, page: q.page, pageSize: q.pageSize };
  }
}
