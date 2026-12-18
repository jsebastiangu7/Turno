import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApplicationStatus,
  ApplicationType,
  AssignmentStatus,
  CounterOfferStatus,
  PaymentType,
  Prisma,
  ShiftStatus,
  ValidationStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { MatchingService, OPEN_STATUSES } from '../matching/matching.service.js';
import { SHIFT_INCLUDE, presentShift } from '../shifts/shifts.service.js';
import { approxKm } from '../common/utils/geo.js';
import { SystemConfigService } from '../system-config/system-config.service.js';
import type { AuthUser } from '../common/decorators/current-user.decorator.js';
import type { RequestMeta } from '../common/decorators/request-meta.decorator.js';

type Tx = Prisma.TransactionClient;

export const SLOT_TAKEN = 'El cupo acaba de ser ocupado por otra persona';
const NOT_AVAILABLE = 'Este turno ya no está disponible';

interface ClaimedSlot {
  filled_slots: number;
  required_slots: number;
  status: ShiftStatus;
}

/**
 * Contratación: aceptaciones directas, contraofertas y cancelaciones.
 *
 * Regla de oro de concurrencia: un cupo SOLO se consume con un UPDATE condicional
 * (`filled_slots < required_slots`) que PostgreSQL ejecuta con bloqueo de fila.
 * Dos transacciones que compiten por el último cupo se serializan sobre esa fila:
 * la segunda reevalúa la condición, no afecta filas y recibe 409. Además, el CHECK
 * `filled_slots <= required_slots` y el índice único (shift_id, person_id) son una
 * segunda barrera en la base de datos.
 */
@Injectable()
export class HiringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly matching: MatchingService,
    private readonly config: SystemConfigService,
  ) {}

  // ───────────────────────── Primitivas atómicas ─────────────────────────

  /** Ocupa un cupo de forma atómica. Devuelve null si ya no hay cupo o el turno no está abierto. */
  private async claimSlot(tx: Tx, shiftId: string): Promise<ClaimedSlot | null> {
    const rows = await tx.$queryRaw<ClaimedSlot[]>`
      UPDATE shifts SET
        filled_slots = filled_slots + 1,
        status = CASE WHEN filled_slots + 1 >= required_slots THEN 'CUPO_COMPLETO'::"ShiftStatus" ELSE 'ABIERTO'::"ShiftStatus" END,
        filled_at = CASE WHEN filled_slots + 1 >= required_slots THEN now() ELSE filled_at END,
        updated_at = now()
      WHERE id = ${shiftId}::uuid
        AND status IN ('PUBLICADO', 'ABIERTO')
        AND filled_slots < required_slots
        AND starts_at > now()
      RETURNING filled_slots, required_slots, status`;
    return rows[0] ?? null;
  }

  /** Libera un cupo (cancelación de una persona) y reabre el turno si estaba completo. */
  private async releaseSlot(tx: Tx, shiftId: string) {
    const n = await tx.$executeRaw`
      UPDATE shifts SET
        filled_slots = filled_slots - 1,
        status = CASE
          WHEN status IN ('CUPO_COMPLETO', 'ABIERTO', 'PUBLICADO')
            THEN CASE WHEN filled_slots - 1 = 0 THEN 'PUBLICADO'::"ShiftStatus" ELSE 'ABIERTO'::"ShiftStatus" END
          ELSE status END,
        filled_at = NULL,
        updated_at = now()
      WHERE id = ${shiftId}::uuid AND filled_slots > 0`;
    if (n !== 1) throw new ConflictException('No se pudo liberar el cupo');
  }

  /** Serializa las operaciones de una misma persona (evita aceptar dos turnos que se cruzan a la vez). */
  private async lockPerson(tx: Tx, personId: string) {
    await tx.$queryRaw`SELECT id FROM person_profiles WHERE id = ${personId}::uuid FOR UPDATE`;
  }

  private async lockShift(tx: Tx, shiftId: string) {
    await tx.$queryRaw`SELECT id FROM shifts WHERE id = ${shiftId}::uuid FOR UPDATE`;
  }

  /**
   * Ejecuta una transacción y la reintenta si PostgreSQL la aborta por interbloqueo o
   * conflicto de serialización (no debería ocurrir con el orden de bloqueo fijo; es una red de seguridad).
   */
  private async tx<T>(fn: (tx: Tx) => Promise<T>, attempts = 3): Promise<T> {
    for (let i = 1; ; i++) {
      try {
        return await this.prisma.$transaction(fn, { timeout: 10_000 });
      } catch (e) {
        const code = e instanceof Prisma.PrismaClientKnownRequestError ? ((e.meta?.code as string | undefined) ?? e.code) : undefined;
        if (i < attempts && (code === '40P01' || code === '40001' || code === 'P2034')) continue;
        throw e;
      }
    }
  }

  /** Por qué no se pudo ocupar el cupo: lleno (carrera perdida) o turno cerrado. */
  private async whyNoSlot(tx: Tx, shiftId: string): Promise<string> {
    const s = await tx.shift.findUnique({ where: { id: shiftId }, select: { status: true, filledSlots: true, requiredSlots: true, startsAt: true } });
    if (!s) return NOT_AVAILABLE;
    if (s.startsAt <= new Date()) return 'Este turno ya empezó';
    if (s.status === ShiftStatus.CUPO_COMPLETO || s.filledSlots >= s.requiredSlots) return SLOT_TAKEN;
    return NOT_AVAILABLE;
  }

  private async personOf(userId: string) {
    const p = await this.prisma.personProfile.findUnique({
      where: { userId },
      select: { id: true, userId: true, firstName: true, lastName: true, skills: true, birthDate: true, validationStatus: true },
    });
    if (!p) throw new ForbiddenException('Perfil de persona no encontrado');
    return p;
  }

  private async companyOf(userId: string) {
    const c = await this.prisma.company.findUnique({ where: { userId }, select: { id: true, userId: true, tradeName: true, validationStatus: true } });
    if (!c) throw new ForbiddenException('Perfil de empresa no encontrado');
    return c;
  }

  private assertPersonCanWork(p: { validationStatus: ValidationStatus }) {
    if (p.validationStatus !== ValidationStatus.VALIDADO) {
      throw new ForbiddenException('Tu cuenta debe estar validada (documentos aprobados) para aceptar turnos');
    }
  }

  /** Requisitos de la persona para un turno (dentro de la transacción, con la persona bloqueada). */
  private async assertEligible(
    tx: Tx,
    person: { id: string; skills: string[]; birthDate: Date },
    shift: { id: string; requiredSkills: string[]; minAge: number | null; startsAt: Date; endsAt: Date },
  ) {
    // Las habilidades solicitadas NO bloquean: la empresa ve el % de coincidencia y las faltantes
    if (shift.minAge) {
      const limit = new Date(shift.startsAt);
      limit.setFullYear(limit.getFullYear() - shift.minAge);
      if (person.birthDate > limit) throw new ForbiddenException(`Este turno exige mínimo ${shift.minAge} años`);
    }
    const existing = await tx.shiftAssignment.findUnique({ where: { shiftId_personId: { shiftId: shift.id, personId: person.id } } });
    if (existing && existing.status !== AssignmentStatus.CANCELADA) throw new ConflictException('Ya tienes este turno confirmado');
    if (existing) {
      // Quien canceló puede volver a tomar el turno tras una espera configurable
      const cooldown = Number(await this.config.get('hiring.rejoinCooldownSeconds'));
      const waitMs = (existing.cancelledAt?.getTime() ?? 0) + cooldown * 1000 - Date.now();
      if (waitMs > 0) {
        throw new ConflictException(`Cancelaste este turno hace un momento. Podrás volver a tomarlo en ${Math.ceil(waitMs / 1000)} segundos`);
      }
    }
    const overlap = await tx.shiftAssignment.findFirst({
      where: {
        personId: person.id,
        status: { in: [AssignmentStatus.CONFIRMADA, AssignmentStatus.EN_CURSO] },
        shift: { startsAt: { lt: shift.endsAt }, endsAt: { gt: shift.startsAt } },
      },
      select: { shift: { select: { title: true } } },
    });
    if (overlap) throw new ConflictException(`Se cruza con otro turno que ya tienes: "${overlap.shift.title}"`);
  }

  /**
   * Crea la asignación o reactiva la que la persona había cancelado en este turno
   * (el índice único shift_id + person_id se mantiene como barrera contra duplicados).
   */
  private async saveAssignment(tx: Tx, data: { shiftId: string; personId: string; agreedAmount: Prisma.Decimal; counterOfferId?: string }) {
    const distanceMeters = await this.distanceMeters(tx, data.shiftId, data.personId);
    const reactivated = await tx.shiftAssignment.updateMany({
      where: { shiftId: data.shiftId, personId: data.personId, status: AssignmentStatus.CANCELADA },
      data: { status: AssignmentStatus.CONFIRMADA, agreedAmount: data.agreedAmount, counterOfferId: data.counterOfferId ?? null, distanceMeters, acceptedAt: new Date(), cancelledAt: null },
    });
    if (reactivated.count) return tx.shiftAssignment.findUniqueOrThrow({ where: { shiftId_personId: { shiftId: data.shiftId, personId: data.personId } } });
    return tx.shiftAssignment.create({ data: { ...data, distanceMeters } });
  }

  private async distanceMeters(tx: Tx, shiftId: string, personId: string): Promise<number | null> {
    const [r] = await tx.$queryRaw<{ m: number | null }[]>`
      SELECT ST_Distance(s.location, p.location) AS m FROM shifts s, person_profiles p
      WHERE s.id = ${shiftId}::uuid AND p.id = ${personId}::uuid AND p.location IS NOT NULL`;
    return r?.m === null || r?.m === undefined ? null : Math.round(r.m);
  }

  /** Cuando un turno se llena, las contraofertas pendientes pasan a SIN_CUPO. */
  private async closePendingOffers(tx: Tx, shiftId: string, actorId: string) {
    const pending = await tx.counterOffer.findMany({
      where: { shiftId, status: CounterOfferStatus.PENDIENTE },
      select: { id: true, proposedAmount: true, applicationId: true, person: { select: { userId: true } } },
    });
    if (!pending.length) return [];
    await tx.counterOffer.updateMany({ where: { id: { in: pending.map((p) => p.id) } }, data: { status: CounterOfferStatus.SIN_CUPO, decidedAt: new Date() } });
    await tx.shiftApplication.updateMany({ where: { id: { in: pending.map((p) => p.applicationId) } }, data: { status: ApplicationStatus.RECHAZADA } });
    await tx.counterOfferEvent.createMany({
      data: pending.map((p) => ({ counterOfferId: p.id, status: CounterOfferStatus.SIN_CUPO, amount: p.proposedAmount, actorId, note: 'El turno completó sus cupos' })),
    });
    return pending.map((p) => p.person.userId);
  }

  private notifyNoSlot(userIds: string[], title: string, shiftId: string) {
    for (const userId of userIds) {
      void this.notifications.notify({ userId, type: 'CONTRAOFERTA_SIN_CUPO', title: 'Turno completo', body: `El turno "${title}" ya completó sus cupos; tu contraoferta quedó cerrada.`, data: { shiftId } });
    }
  }

  // ───────────────────────── Persona: aceptar ─────────────────────────

  /** Aceptación directa al valor publicado. Atómica: o se confirma con cupo, o nada cambia. */
  async accept(user: AuthUser, shiftId: string, meta: RequestMeta) {
    const person = await this.personOf(user.id);
    this.assertPersonCanWork(person);

    const result = await this.tx(async (tx) => {
      await this.lockPerson(tx, person.id);
      const shift = await tx.shift.findUnique({ where: { id: shiftId }, include: { company: { select: { userId: true } } } });
      if (!shift || !OPEN_STATUSES.includes(shift.status) && shift.status !== ShiftStatus.CUPO_COMPLETO) throw new NotFoundException(NOT_AVAILABLE);
      await this.assertEligible(tx, person, shift);

      const slot = await this.claimSlot(tx, shiftId);
      if (!slot) throw new ConflictException(await this.whyNoSlot(tx, shiftId));

      const application = await tx.shiftApplication.create({
        data: { shiftId, personId: person.id, type: ApplicationType.ACEPTACION_DIRECTA, status: ApplicationStatus.ACEPTADA },
      });
      const assignment = await this.saveAssignment(tx, { shiftId, personId: person.id, agreedAmount: shift.amount });
      // Si tenía una contraoferta pendiente y aceptó el valor publicado, se retira
      const own = await tx.counterOffer.findFirst({ where: { shiftId, personId: person.id, status: CounterOfferStatus.PENDIENTE } });
      if (own) {
        await tx.counterOffer.update({ where: { id: own.id }, data: { status: CounterOfferStatus.RETIRADA, decidedAt: new Date() } });
        await tx.counterOfferEvent.create({ data: { counterOfferId: own.id, status: CounterOfferStatus.RETIRADA, amount: own.proposedAmount, actorId: user.id, note: 'Aceptó el valor publicado' } });
      }
      const full = slot.status === ShiftStatus.CUPO_COMPLETO;
      const closed = full ? await this.closePendingOffers(tx, shiftId, user.id) : [];
      await this.audit.log(
        { userId: user.id, action: 'SHIFT_ACCEPTED', entity: 'ShiftAssignment', entityId: assignment.id, metadata: { shiftId, applicationId: application.id, filledSlots: slot.filled_slots, requiredSlots: slot.required_slots }, meta },
        tx,
      );
      return { assignment, shift, slot, closed };
    });

    const { shift, slot } = result;
    void this.notifications.notify({
      userId: shift.company.userId,
      type: 'TURNO_ACEPTADO',
      title: 'Nueva persona confirmada',
      body: `${person.firstName} ${person.lastName.charAt(0)}. confirmó "${shift.title}". Llevas ${slot.filled_slots} de ${slot.required_slots}.`,
      data: { shiftId },
      email: slot.status === ShiftStatus.CUPO_COMPLETO,
    });
    if (slot.status === ShiftStatus.CUPO_COMPLETO) {
      void this.notifications.notify({ userId: shift.company.userId, type: 'TURNO_COMPLETO', title: 'Turno completo', body: `"${shift.title}" completó sus ${slot.required_slots} cupos.`, data: { shiftId } });
      this.notifyNoSlot(result.closed, shift.title, shiftId);
    }
    return {
      assignmentId: result.assignment.id,
      status: result.assignment.status,
      agreedAmount: Number(result.assignment.agreedAmount),
      shift: { id: shiftId, filledSlots: slot.filled_slots, requiredSlots: slot.required_slots, status: slot.status, address: shift.address },
    };
  }

  // ───────────────────────── Persona: contraofertas ─────────────────────────

  async createCounterOffer(user: AuthUser, shiftId: string, proposedAmount: number, message: string | undefined, meta: RequestMeta) {
    const person = await this.personOf(user.id);
    this.assertPersonCanWork(person);
    const offer = await this.tx(async (tx) => {
      await this.lockPerson(tx, person.id);
      const shift = await tx.shift.findUnique({ where: { id: shiftId } });
      if (!shift || !OPEN_STATUSES.includes(shift.status) || shift.startsAt <= new Date()) throw new ConflictException(NOT_AVAILABLE);
      if (shift.paymentType !== PaymentType.NEGOCIABLE) throw new BadRequestException('Este turno tiene pago fijo: solo se puede aceptar al valor publicado');
      if (shift.filledSlots >= shift.requiredSlots) throw new ConflictException(SLOT_TAKEN);
      if (proposedAmount === Number(shift.amount)) throw new BadRequestException('Tu propuesta es igual al valor publicado: acepta directamente');
      await this.assertEligible(tx, person, shift);
      const application = await tx.shiftApplication.create({ data: { shiftId, personId: person.id, type: ApplicationType.CONTRAOFERTA } });
      // El índice único parcial impide dos contraofertas pendientes de la misma persona (→ 409)
      const created = await tx.counterOffer.create({
        data: { applicationId: application.id, shiftId, personId: person.id, originalAmount: shift.amount, proposedAmount, message, createdById: user.id },
      });
      await tx.counterOfferEvent.create({ data: { counterOfferId: created.id, status: CounterOfferStatus.PENDIENTE, amount: proposedAmount, actorId: user.id, note: message } });
      await this.audit.log({ userId: user.id, action: 'COUNTER_OFFER_CREATED', entity: 'CounterOffer', entityId: created.id, metadata: { shiftId, proposedAmount, originalAmount: Number(shift.amount) }, meta }, tx);
      return { ...created, shift };
    }).catch((e: unknown) => {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Ya tienes una contraoferta pendiente para este turno');
      throw e;
    });
    const company = await this.prisma.company.findUniqueOrThrow({ where: { id: offer.shift.companyId }, select: { userId: true } });
    void this.notifications.notify({
      userId: company.userId,
      type: 'CONTRAOFERTA_RECIBIDA',
      title: 'Nueva contraoferta',
      body: `${person.firstName} ${person.lastName.charAt(0)}. propone $${proposedAmount.toLocaleString('es-CO')} para "${offer.shift.title}".`,
      data: { shiftId, counterOfferId: offer.id },
      email: true,
    });
    return { id: offer.id, status: offer.status, proposedAmount: Number(offer.proposedAmount), originalAmount: Number(offer.originalAmount) };
  }

  async withdrawCounterOffer(user: AuthUser, id: string, meta: RequestMeta) {
    const person = await this.personOf(user.id);
    await this.tx(async (tx) => {
      const res = await tx.counterOffer.updateMany({ where: { id, personId: person.id, status: CounterOfferStatus.PENDIENTE }, data: { status: CounterOfferStatus.RETIRADA, decidedAt: new Date() } });
      if (res.count !== 1) throw new ConflictException('Esta contraoferta ya no está pendiente');
      const o = await tx.counterOffer.findUniqueOrThrow({ where: { id } });
      await tx.shiftApplication.update({ where: { id: o.applicationId }, data: { status: ApplicationStatus.RETIRADA } });
      await tx.counterOfferEvent.create({ data: { counterOfferId: id, status: CounterOfferStatus.RETIRADA, amount: o.proposedAmount, actorId: user.id } });
      await this.audit.log({ userId: user.id, action: 'COUNTER_OFFER_WITHDRAWN', entity: 'CounterOffer', entityId: id, meta }, tx);
    });
    return { id, status: CounterOfferStatus.RETIRADA };
  }

  async myCounterOffers(user: AuthUser) {
    const person = await this.personOf(user.id);
    const offers = await this.prisma.counterOffer.findMany({
      where: { personId: person.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { shift: { include: SHIFT_INCLUDE } },
    });
    return offers.map((o) => ({
      id: o.id,
      status: o.status,
      originalAmount: Number(o.originalAmount),
      proposedAmount: Number(o.proposedAmount),
      message: o.message,
      createdAt: o.createdAt,
      decidedAt: o.decidedAt,
      shift: presentShift(o.shift, { showAddress: false }),
    }));
  }

  // ───────────────────────── Empresa: decidir contraofertas ─────────────────────────

  private async offerForCompany(companyId: string, id: string) {
    const o = await this.prisma.counterOffer.findFirst({
      where: { id, shift: { companyId } },
      include: { shift: true, person: { select: { id: true, userId: true, skills: true, birthDate: true, firstName: true } } },
    });
    if (!o) throw new NotFoundException('Contraoferta no encontrada');
    return o;
  }

  /**
   * Aceptar una contraoferta consume un cupo con la misma primitiva atómica.
   * Si el cupo ya no existe, la contraoferta queda SIN_CUPO y se responde 409.
   */
  async acceptCounterOffer(user: AuthUser, id: string, meta: RequestMeta) {
    const company = await this.companyOf(user.id);
    const o = await this.offerForCompany(company.id, id);

    const outcome = await this.tx(async (tx) => {
      // Orden de bloqueo fijo en todo el módulo: persona → turno → contraofertas (evita interbloqueos)
      await this.lockPerson(tx, o.personId);
      await this.lockShift(tx, o.shiftId);
      // Decisión condicional: dos clics simultáneos no aceptan dos veces
      const res = await tx.counterOffer.updateMany({ where: { id, status: CounterOfferStatus.PENDIENTE }, data: { status: CounterOfferStatus.ACEPTADA, decidedAt: new Date(), decidedById: user.id } });
      if (res.count !== 1) throw new ConflictException('Esta contraoferta ya fue decidida o retirada');
      await this.assertEligible(tx, o.person, o.shift);
      const slot = await this.claimSlot(tx, o.shiftId);
      if (!slot) {
        // Sin cupo: la contraoferta se cierra como SIN_CUPO en esta misma transacción
        const reason = await this.whyNoSlot(tx, o.shiftId);
        await tx.counterOffer.update({ where: { id }, data: { status: CounterOfferStatus.SIN_CUPO } });
        await tx.shiftApplication.update({ where: { id: o.applicationId }, data: { status: ApplicationStatus.RECHAZADA } });
        await tx.counterOfferEvent.create({ data: { counterOfferId: id, status: CounterOfferStatus.SIN_CUPO, amount: o.proposedAmount, actorId: user.id, note: reason } });
        return { ok: false as const, reason };
      }

      const assignment = await this.saveAssignment(tx, { shiftId: o.shiftId, personId: o.personId, agreedAmount: o.proposedAmount, counterOfferId: id });
      await tx.shiftApplication.update({ where: { id: o.applicationId }, data: { status: ApplicationStatus.ACEPTADA } });
      await tx.counterOfferEvent.create({ data: { counterOfferId: id, status: CounterOfferStatus.ACEPTADA, amount: o.proposedAmount, actorId: user.id } });
      const closed = slot.status === ShiftStatus.CUPO_COMPLETO ? await this.closePendingOffers(tx, o.shiftId, user.id) : [];
      await this.audit.log({ userId: user.id, action: 'COUNTER_OFFER_ACCEPTED', entity: 'CounterOffer', entityId: id, metadata: { shiftId: o.shiftId, assignmentId: assignment.id, agreedAmount: Number(o.proposedAmount) }, meta }, tx);
      return { ok: true as const, assignment, slot, closed };
    });

    if (!outcome.ok) {
      throw new ConflictException(outcome.reason);
    }

    void this.notifications.notify({
      userId: o.person.userId,
      type: 'CONTRAOFERTA_ACEPTADA',
      title: '¡Contraoferta aceptada!',
      body: `${company.tradeName} aceptó tu propuesta de $${Number(o.proposedAmount).toLocaleString('es-CO')} para "${o.shift.title}". Ya estás confirmado.`,
      data: { shiftId: o.shiftId, assignmentId: outcome.assignment.id },
      email: true,
    });
    this.notifyNoSlot(outcome.closed, o.shift.title, o.shiftId);
    return { id, status: CounterOfferStatus.ACEPTADA, assignmentId: outcome.assignment.id, filledSlots: outcome.slot.filled_slots, requiredSlots: outcome.slot.required_slots };
  }

  async rejectCounterOffer(user: AuthUser, id: string, reason: string | undefined, meta: RequestMeta) {
    const company = await this.companyOf(user.id);
    const o = await this.offerForCompany(company.id, id);
    await this.tx(async (tx) => {
      const res = await tx.counterOffer.updateMany({ where: { id, status: CounterOfferStatus.PENDIENTE }, data: { status: CounterOfferStatus.RECHAZADA, decidedAt: new Date(), decidedById: user.id } });
      if (res.count !== 1) throw new ConflictException('Esta contraoferta ya fue decidida o retirada');
      await tx.shiftApplication.update({ where: { id: o.applicationId }, data: { status: ApplicationStatus.RECHAZADA } });
      await tx.counterOfferEvent.create({ data: { counterOfferId: id, status: CounterOfferStatus.RECHAZADA, amount: o.proposedAmount, actorId: user.id, note: reason } });
      await this.audit.log({ userId: user.id, action: 'COUNTER_OFFER_REJECTED', entity: 'CounterOffer', entityId: id, metadata: { reason: reason ?? null }, meta }, tx);
    });
    void this.notifications.notify({
      userId: o.person.userId,
      type: 'CONTRAOFERTA_RECHAZADA',
      title: 'Contraoferta no aceptada',
      body: `${company.tradeName} no aceptó tu propuesta para "${o.shift.title}".${reason ? ` ${reason}` : ''} Aún puedes aceptar el valor publicado si hay cupo.`,
      data: { shiftId: o.shiftId },
    });
    return { id, status: CounterOfferStatus.RECHAZADA };
  }

  async counterOfferHistory(user: AuthUser, id: string) {
    const o = await this.prisma.counterOffer.findUnique({
      where: { id },
      include: { history: { orderBy: { createdAt: 'asc' } }, shift: { select: { companyId: true } }, person: { select: { userId: true } } },
    });
    if (!o) throw new NotFoundException('Contraoferta no encontrada');
    const company = user.role === 'EMPRESA' ? await this.companyOf(user.id) : null;
    const allowed = user.role === 'ADMINISTRADOR' || o.person.userId === user.id || company?.id === o.shift.companyId;
    if (!allowed) throw new NotFoundException('Contraoferta no encontrada');
    return o.history.map((h) => ({ status: h.status, amount: Number(h.amount), note: h.note, createdAt: h.createdAt, byMe: h.actorId === user.id }));
  }

  // ───────────────────────── Asignaciones ─────────────────────────

  async myAssignments(user: AuthUser, view: string) {
    const person = await this.personOf(user.id);
    const now = new Date();
    const where: Prisma.ShiftAssignmentWhereInput =
      view === 'historial'
        ? {
            personId: person.id,
            OR: [
              { status: { in: [AssignmentStatus.FINALIZADA, AssignmentStatus.CANCELADA, AssignmentStatus.NO_ASISTIO] } },
              { status: AssignmentStatus.CONFIRMADA, shift: { endsAt: { lt: now } } },
            ],
          }
        : // Un turno en curso sigue en "próximos" aunque ya haya pasado la hora de fin, hasta registrar la salida
          { personId: person.id, OR: [{ status: AssignmentStatus.EN_CURSO }, { status: AssignmentStatus.CONFIRMADA, shift: { endsAt: { gte: now } } }] };
    const items = await this.prisma.shiftAssignment.findMany({
      where,
      orderBy: { shift: { startsAt: view === 'historial' ? 'desc' : 'asc' } },
      take: 100,
      include: {
        billing: { select: { id: true, status: true, paymentMethod: true } },
        shift: { include: { ...SHIFT_INCLUDE, company: { select: { id: true, tradeName: true, ratingAvg: true, ratingCount: true, city: true, contactName: true, contactPhone: true } } } },
      },
    });
    const earlyMin = Number(await this.config.get('attendance.checkInEarlyMinutes'));
    return items.map((a) => {
      const active = a.status === AssignmentStatus.CONFIRMADA || a.status === AssignmentStatus.EN_CURSO;
      return {
        id: a.id,
        status: a.status,
        agreedAmount: Number(a.agreedAmount),
        acceptedAt: a.acceptedAt,
        cancelledAt: a.cancelledAt,
        startedAt: a.startedAt,
        finishedAt: a.finishedAt,
        checkInOpensAt: new Date(a.shift.startsAt.getTime() - earlyMin * 60_000),
        distanceKm: approxKm(a.distanceMeters),
        viaCounterOffer: !!a.counterOfferId,
        billing: a.billing,
        shift: presentShift(a.shift, { showAddress: active }),
        // Contacto de la empresa solo para turnos confirmados
        contact: active ? { name: a.shift.company.contactName, phone: a.shift.company.contactPhone } : null,
      };
    });
  }

  /** La persona cancela su participación antes de que empiece el turno; el cupo se libera atómicamente. */
  async cancelAssignment(user: AuthUser, id: string, reason: string | undefined, meta: RequestMeta) {
    const person = await this.personOf(user.id);
    const result = await this.tx(async (tx) => {
      const a = await tx.shiftAssignment.findFirst({ where: { id, personId: person.id }, include: { shift: { include: { company: { select: { userId: true } } } } } });
      if (!a) throw new NotFoundException('Asignación no encontrada');
      await this.lockPerson(tx, person.id);
      await this.lockShift(tx, a.shiftId);
      if (a.shift.startsAt <= new Date()) throw new ConflictException('El turno ya empezó; comunícate con la empresa');
      const res = await tx.shiftAssignment.updateMany({ where: { id, status: AssignmentStatus.CONFIRMADA }, data: { status: AssignmentStatus.CANCELADA, cancelledAt: new Date() } });
      if (res.count !== 1) throw new ConflictException('Esta asignación ya no está confirmada');
      await this.releaseSlot(tx, a.shiftId);
      const hoursBefore = Math.round(((a.shift.startsAt.getTime() - Date.now()) / 3_600_000) * 10) / 10;
      await this.audit.log({ userId: user.id, action: 'ASSIGNMENT_CANCELLED_BY_PERSON', entity: 'ShiftAssignment', entityId: id, metadata: { shiftId: a.shiftId, hoursBefore, reason: reason ?? null }, meta }, tx);
      return { a, hoursBefore };
    });
    void this.notifications.notify({
      userId: result.a.shift.company.userId,
      type: 'ASIGNACION_CANCELADA',
      title: 'Una persona canceló',
      body: `${person.firstName} ${person.lastName.charAt(0)}. canceló su cupo en "${result.a.shift.title}" (${result.hoursBefore} h antes). El cupo volvió a estar disponible.`,
      data: { shiftId: result.a.shiftId },
      email: result.hoursBefore < 24,
    });
    return { id, status: AssignmentStatus.CANCELADA };
  }
}
