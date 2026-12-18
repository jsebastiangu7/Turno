import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AssignmentStatus, Prisma, Role, ShiftStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SystemConfigService } from '../system-config/system-config.service.js';
import { BillingService } from '../billing/billing.service.js';
import type { AuthUser } from '../common/decorators/current-user.decorator.js';
import type { RequestMeta } from '../common/decorators/request-meta.decorator.js';

export interface CheckPoint {
  lat?: number;
  lng?: number;
}

const CLOSED: ShiftStatus[] = [ShiftStatus.BORRADOR, ShiftStatus.CANCELADO, ShiftStatus.FINALIZADO];

/** Hora local de Colombia para mensajes (ej. "6:30 p. m."). */
export function hourLabel(d: Date) {
  return d.toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' });
}

/**
 * Asistencia: llegada (check-in) y salida (check-out) de cada persona, inasistencias y cierre del turno.
 * La persona marca su propia llegada/salida; la empresa también puede registrarlas por ella.
 * La ubicación es opcional: si se comparte, se guarda la distancia al lugar del turno (no bloquea).
 *
 * Estados: asignación CONFIRMADA → EN_CURSO (llegada) → FINALIZADA (salida) | NO_ASISTIO.
 * Turno: pasa a EN_CURSO con la primera llegada después de la hora de inicio y a FINALIZADO
 * solo cuando la empresa confirma que terminó; ahí se crea la cuenta de cobro de cada persona que trabajó.
 */
@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly config: SystemConfigService,
    private readonly billing: BillingService,
  ) {}

  /** Asignación visible para quien consulta: la propia persona o la empresa dueña del turno. */
  private async assignmentFor(user: AuthUser, id: string) {
    const a = await this.prisma.shiftAssignment.findUnique({
      where: { id },
      include: {
        person: { select: { userId: true, firstName: true, lastName: true } },
        shift: { select: { id: true, title: true, status: true, startsAt: true, endsAt: true, company: { select: { userId: true, tradeName: true } } } },
      },
    });
    const allowed = a && ((user.role === Role.PERSONA && a.person.userId === user.id) || (user.role === Role.EMPRESA && a.shift.company.userId === user.id));
    if (!a || !allowed) throw new NotFoundException('Asignación no encontrada');
    return a;
  }

  private async metersTo(shiftId: string, p?: CheckPoint): Promise<number | null> {
    if (p?.lat === undefined || p?.lng === undefined) return null;
    const [r] = await this.prisma.$queryRaw<{ m: number }[]>`
      SELECT ST_Distance(location, ST_SetSRID(ST_MakePoint(${p.lng}, ${p.lat}), 4326)::geography) AS m FROM shifts WHERE id = ${shiftId}::uuid`;
    return r ? Math.round(r.m) : null;
  }

  async checkIn(user: AuthUser, id: string, point: CheckPoint, meta: RequestMeta) {
    const a = await this.assignmentFor(user, id);
    if (CLOSED.includes(a.shift.status)) throw new ConflictException('Este turno ya no está activo');
    const earlyMin = Number(await this.config.get('attendance.checkInEarlyMinutes'));
    const opensAt = new Date(a.shift.startsAt.getTime() - earlyMin * 60_000);
    const now = new Date();
    if (now < opensAt) throw new ConflictException(`La llegada se puede marcar desde las ${hourLabel(opensAt)}`);
    if (now > a.shift.endsAt) throw new ConflictException('El turno ya terminó; la empresa puede cerrarlo desde su panel');
    const meters = await this.metersTo(a.shiftId, point);

    await this.prisma.$transaction(async (tx) => {
      const res = await tx.shiftAssignment.updateMany({
        where: { id, status: AssignmentStatus.CONFIRMADA },
        data: { status: AssignmentStatus.EN_CURSO, startedAt: now, startedBy: user.role, checkInMeters: meters },
      });
      if (res.count !== 1) throw new ConflictException(a.status === AssignmentStatus.EN_CURSO ? 'La llegada ya estaba registrada' : 'Esta asignación no está confirmada');
      // El turno pasa a "en curso" solo desde su hora de inicio (antes sigue abierto a nuevos cupos)
      await tx.$executeRaw`
        UPDATE shifts SET status = 'EN_CURSO'::"ShiftStatus", started_at = COALESCE(started_at, now()), updated_at = now()
        WHERE id = ${a.shiftId}::uuid AND starts_at <= now() AND status IN ('PUBLICADO', 'ABIERTO', 'CUPO_COMPLETO')`;
      await this.audit.log({ userId: user.id, action: 'ASSIGNMENT_CHECK_IN', entity: 'ShiftAssignment', entityId: id, metadata: { shiftId: a.shiftId, by: user.role, meters }, meta }, tx);
    });
    if (user.role === Role.EMPRESA) {
      void this.notifications.notify({ userId: a.person.userId, type: 'LLEGADA_REGISTRADA', title: 'Llegada registrada', body: `${a.shift.company.tradeName} registró tu llegada a "${a.shift.title}". ¡Buen turno!`, data: { shiftId: a.shiftId } });
    }
    return { id, status: AssignmentStatus.EN_CURSO, startedAt: now, checkInMeters: meters };
  }

  async checkOut(user: AuthUser, id: string, point: CheckPoint, meta: RequestMeta) {
    const a = await this.assignmentFor(user, id);
    const meters = await this.metersTo(a.shiftId, point);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.shiftAssignment.updateMany({
        where: { id, status: AssignmentStatus.EN_CURSO },
        data: { status: AssignmentStatus.FINALIZADA, finishedAt: now, finishedBy: user.role, checkOutMeters: meters },
      });
      if (res.count !== 1) throw new ConflictException(a.status === AssignmentStatus.FINALIZADA ? 'La salida ya estaba registrada' : 'Primero se debe registrar la llegada');
      await this.audit.log({ userId: user.id, action: 'ASSIGNMENT_CHECK_OUT', entity: 'ShiftAssignment', entityId: id, metadata: { shiftId: a.shiftId, by: user.role, meters }, meta }, tx);
    });
    if (user.role === Role.EMPRESA) {
      void this.notifications.notify({ userId: a.person.userId, type: 'SALIDA_REGISTRADA', title: 'Turno terminado', body: `${a.shift.company.tradeName} registró tu salida de "${a.shift.title}". ¡Gracias!`, data: { shiftId: a.shiftId } });
    } else {
      void this.notifications.notify({ userId: a.shift.company.userId, type: 'SALIDA_REGISTRADA', title: 'Salida registrada', body: `${a.person.firstName} ${a.person.lastName.charAt(0)}. registró su salida de "${a.shift.title}". Cuando todos terminen, confirma el fin del turno para generar las cuentas de cobro.`, data: { shiftId: a.shiftId } });
    }
    return { id, status: AssignmentStatus.FINALIZADA, finishedAt: now, checkOutMeters: meters };
  }

  /** La empresa marca que una persona confirmada no llegó (solo después de la hora de inicio). */
  async noShow(user: AuthUser, id: string, meta: RequestMeta) {
    const a = await this.assignmentFor(user, id);
    if (a.shift.startsAt > new Date()) throw new ConflictException(`Podrás marcar la inasistencia desde las ${hourLabel(a.shift.startsAt)}`);
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.shiftAssignment.updateMany({ where: { id, status: AssignmentStatus.CONFIRMADA }, data: { status: AssignmentStatus.NO_ASISTIO } });
      if (res.count !== 1) throw new ConflictException('Solo se marca inasistencia a personas confirmadas sin llegada registrada');
      await this.audit.log({ userId: user.id, action: 'ASSIGNMENT_NO_SHOW', entity: 'ShiftAssignment', entityId: id, metadata: { shiftId: a.shiftId }, meta }, tx);
    });
    void this.notifications.notify({ userId: a.person.userId, type: 'INASISTENCIA', title: 'Inasistencia registrada', body: `${a.shift.company.tradeName} registró que no asististe a "${a.shift.title}". Si es un error, comunícate con la empresa.`, data: { shiftId: a.shiftId }, email: true });
    return { id, status: AssignmentStatus.NO_ASISTIO };
  }

  /**
   * La empresa confirma que el turno terminó: quienes están en curso quedan finalizados (salida = ahora),
   * quienes nunca registraron llegada quedan como "no asistió" y a cada persona que trabajó
   * se le crea su cuenta de cobro y se le pide firmarla.
   */
  async finishShift(user: AuthUser, shiftId: string, meta: RequestMeta) {
    const shift = await this.prisma.shift.findFirst({ where: { id: shiftId, company: { userId: user.id } }, select: { id: true, title: true, status: true, startsAt: true } });
    if (!shift) throw new NotFoundException('Turno no encontrado');
    if (CLOSED.includes(shift.status)) throw new ConflictException('Este turno ya no está activo');
    if (shift.startsAt > new Date()) throw new ConflictException(`El turno empieza a las ${hourLabel(shift.startsAt)}; podrás finalizarlo después de esa hora`);

    const result = await this.prisma.$transaction(async (tx) => {
      const affected = await tx.shiftAssignment.findMany({
        where: { shiftId, status: { in: [AssignmentStatus.EN_CURSO, AssignmentStatus.CONFIRMADA] } },
        select: { id: true, status: true, person: { select: { userId: true } } },
      });
      const now = new Date();
      const finished = await tx.shiftAssignment.updateMany({ where: { shiftId, status: AssignmentStatus.EN_CURSO }, data: { status: AssignmentStatus.FINALIZADA, finishedAt: now, finishedBy: Role.EMPRESA } });
      const noShows = await tx.shiftAssignment.updateMany({ where: { shiftId, status: AssignmentStatus.CONFIRMADA }, data: { status: AssignmentStatus.NO_ASISTIO } });
      const res = await tx.shift.updateMany({
        where: { id: shiftId, status: { notIn: CLOSED } },
        data: { status: ShiftStatus.FINALIZADO, finishedAt: now },
      });
      if (res.count !== 1) throw new ConflictException('Este turno ya no está activo');
      await tx.$executeRaw`UPDATE shifts SET started_at = COALESCE(started_at, starts_at) WHERE id = ${shiftId}::uuid`;
      const bills = await this.billing.createForShift(tx, shiftId);
      await this.audit.log({ userId: user.id, action: 'SHIFT_FINISHED', entity: 'Shift', entityId: shiftId, metadata: { finished: finished.count, noShows: noShows.count, billingStatements: bills.length }, meta }, tx);
      return { affected, bills, finished: finished.count, noShows: noShows.count };
    });
    for (const a of result.affected.filter((x) => x.status === AssignmentStatus.CONFIRMADA)) {
      void this.notifications.notify({ userId: a.person.userId, type: 'INASISTENCIA', title: 'Inasistencia registrada', body: `La empresa finalizó "${shift.title}" sin registrar tu llegada. Si es un error, comunícate con la empresa.`, data: { shiftId }, email: true });
    }
    for (const b of result.bills) {
      void this.notifications.notify({
        userId: b.personUserId,
        type: 'FIRMAR_CUENTA_COBRO',
        title: 'Turno finalizado: firma tu cuenta de cobro',
        body: `La empresa confirmó el fin de "${shift.title}". Firma tu cuenta de cobro para que te paguen.`,
        data: { shiftId, billingId: b.billingId },
        email: true,
      });
    }
    return { id: shiftId, status: ShiftStatus.FINALIZADO, finished: result.finished, noShows: result.noShows, billingStatements: result.bills.map((b) => b.billingId) };
  }
}
