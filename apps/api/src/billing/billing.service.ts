import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AssignmentStatus, BillingStatus, PaymentMethod, Prisma, RatingDirection, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { StorageService } from '../storage/storage.service.js';
import type { AuthUser } from '../common/decorators/current-user.decorator.js';
import type { RequestMeta } from '../common/decorators/request-meta.decorator.js';
import { buildBillingPdf } from './billing-pdf.js';

type Tx = Prisma.TransactionClient;

/** Firma: PNG en data URL, decodificado no más de 60 KB (el lienzo del navegador la genera pequeña). */
const MAX_SIGNATURE_BYTES = 60_000;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export const PAYMENT_LABEL: Record<PaymentMethod, string> = { TRANSFERENCIA: 'transferencia', EFECTIVO: 'efectivo' };
const money = (v: number) => `$${Math.round(v).toLocaleString('es-CO')}`;

/** Horas programadas del turno (base para turnos pagados por hora). */
export function scheduledHours(startsAt: Date, endsAt: Date) {
  return Math.round(((endsAt.getTime() - startsAt.getTime()) / 3_600_000) * 100) / 100;
}

/** Valor a cobrar: el valor pactado, o valor por hora × horas programadas del turno. */
export function billingAmount(agreed: number, rateUnit: 'POR_TURNO' | 'POR_HORA', startsAt: Date, endsAt: Date) {
  return rateUnit === 'POR_HORA' ? Math.round(agreed * scheduledHours(startsAt, endsAt)) : agreed;
}

const INCLUDE = {
  assignment: {
    select: {
      id: true,
      agreedAmount: true,
      startedAt: true,
      finishedAt: true,
      person: { select: { userId: true, firstName: true, lastName: true, documentType: true, documentNumber: true, phone: true, address: true, city: true } },
      shift: {
        select: {
          id: true,
          title: true,
          startsAt: true,
          endsAt: true,
          rateUnit: true,
          locationName: true,
          address: true,
          city: true,
          company: { select: { userId: true, tradeName: true, legalName: true, nit: true, verificationDigit: true, corporateEmail: true } },
        },
      },
      ratings: { select: { direction: true, score: true, comment: { select: { body: true, status: true } } } },
    },
  },
} satisfies Prisma.BillingStatementInclude;
type Loaded = Prisma.BillingStatementGetPayload<{ include: typeof INCLUDE }>;

/**
 * Cierre de turno con cuenta de cobro.
 * 1. La empresa confirma el fin del turno → se crea una cuenta por persona que trabajó (PENDIENTE_FIRMA).
 * 2. La persona firma → se genera el PDF con su firma (FIRMADA) y se avisa a la empresa.
 * 3. La empresa elige transferencia o efectivo, ve el resumen, puede calificar y cierra (PAGO_INFORMADO).
 * 4. La persona confirma el pago (PAGO_CONFIRMADO) o reporta que no lo recibió (PAGO_NO_RECIBIDO,
 *    con solicitud de pago al correo de la empresa) y luego califica.
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger('Billing');

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly config: ConfigService,
  ) {}

  /** Crea (dentro de la transacción de cierre) las cuentas de cobro de quienes trabajaron el turno. */
  async createForShift(tx: Tx, shiftId: string) {
    const shift = await tx.shift.findUniqueOrThrow({ where: { id: shiftId }, select: { rateUnit: true, startsAt: true, endsAt: true } });
    const worked = await tx.shiftAssignment.findMany({
      where: { shiftId, status: AssignmentStatus.FINALIZADA, billing: null },
      select: { id: true, agreedAmount: true, person: { select: { userId: true } } },
    });
    const created: { billingId: string; personUserId: string; amount: number }[] = [];
    for (const a of worked) {
      const amount = billingAmount(Number(a.agreedAmount), shift.rateUnit, shift.startsAt, shift.endsAt);
      const b = await tx.billingStatement.create({ data: { assignmentId: a.id, amount } });
      await tx.shiftAssignment.update({ where: { id: a.id }, data: { finalAmount: amount } });
      created.push({ billingId: b.id, personUserId: a.person.userId, amount });
    }
    return created;
  }

  private async load(user: AuthUser, id: string): Promise<Loaded> {
    const b = await this.prisma.billingStatement.findUnique({ where: { id }, include: INCLUDE });
    const a = b?.assignment;
    const allowed = a && ((user.role === Role.PERSONA && a.person.userId === user.id) || (user.role === Role.EMPRESA && a.shift.company.userId === user.id));
    if (!b || !allowed) throw new NotFoundException('Cuenta de cobro no encontrada');
    return b;
  }

  private present(user: AuthUser, b: Loaded) {
    const { assignment: a } = b;
    const mine = user.role === Role.EMPRESA ? RatingDirection.EMPRESA_A_PERSONA : RatingDirection.PERSONA_A_EMPRESA;
    const myRating = a.ratings.find((r) => r.direction === mine);
    const isCompany = user.role === Role.EMPRESA;
    const s = b.status;
    return {
      id: b.id,
      number: b.number,
      status: s,
      amount: Number(b.amount),
      agreedAmount: Number(a.agreedAmount),
      rateUnit: a.shift.rateUnit,
      hours: scheduledHours(a.shift.startsAt, a.shift.endsAt),
      paymentMethod: b.paymentMethod,
      signedAt: b.signedAt,
      closedAt: b.closedAt,
      paymentConfirmedAt: b.paymentConfirmedAt,
      paymentDisputedAt: b.paymentDisputedAt,
      createdAt: b.createdAt,
      hasDocument: !!b.documentKey,
      shift: { id: a.shift.id, title: a.shift.title, startsAt: a.shift.startsAt, endsAt: a.shift.endsAt, locationName: a.shift.locationName, address: a.shift.address, city: a.shift.city },
      attendance: { startedAt: a.startedAt, finishedAt: a.finishedAt },
      company: { tradeName: a.shift.company.tradeName },
      person: { firstName: a.person.firstName, lastName: a.person.lastName },
      myRating: myRating ? { score: Number(myRating.score), comment: myRating.comment?.body ?? null } : null,
      actions: {
        sign: !isCompany && s === BillingStatus.PENDIENTE_FIRMA,
        choosePayment: isCompany && s === BillingStatus.FIRMADA,
        close: isCompany && s === BillingStatus.FIRMADA && !!b.paymentMethod,
        confirmPayment: !isCompany && (s === BillingStatus.PAGO_INFORMADO || s === BillingStatus.PAGO_NO_RECIBIDO),
        reportUnpaid: !isCompany && s === BillingStatus.PAGO_INFORMADO,
        rate:
          !myRating &&
          (isCompany ? !!b.paymentMethod : s === BillingStatus.PAGO_CONFIRMADO || s === BillingStatus.PAGO_NO_RECIBIDO),
      },
    };
  }

  async get(user: AuthUser, id: string) {
    return this.present(user, await this.load(user, id));
  }

  async documentUrl(user: AuthUser, id: string) {
    const b = await this.load(user, id);
    if (!b.documentKey) throw new ConflictException('La cuenta de cobro aún no está firmada');
    return { url: await this.storage.signedUrl(b.documentKey, `cuenta-de-cobro-${b.number}.pdf`, 600) };
  }

  /** La persona firma: se guarda la firma y se genera el PDF de la cuenta de cobro con ella. */
  async sign(user: AuthUser, id: string, signature: string, meta: RequestMeta) {
    const b = await this.load(user, id);
    if (user.role !== Role.PERSONA) throw new NotFoundException('Cuenta de cobro no encontrada');
    if (b.status !== BillingStatus.PENDIENTE_FIRMA) throw new ConflictException('Esta cuenta de cobro ya está firmada');
    const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(signature);
    const png = match ? Buffer.from(match[1], 'base64') : null;
    if (!png || png.length < 60 || png.length > MAX_SIGNATURE_BYTES || !png.subarray(0, 8).equals(PNG_MAGIC)) {
      throw new BadRequestException('La firma no es válida. Vuelve a dibujarla.');
    }

    const { assignment: a } = b;
    const signedAt = new Date();
    let pdf: Buffer;
    try {
      pdf = await buildBillingPdf({
        number: b.number,
        city: a.shift.city,
        issuedAt: signedAt,
        company: a.shift.company,
        person: { ...a.person, fullName: `${a.person.firstName} ${a.person.lastName}` },
        shift: { ...a.shift, place: [a.shift.locationName, a.shift.address, a.shift.city].filter(Boolean).join(', ') },
        agreedAmount: Number(a.agreedAmount),
        hours: scheduledHours(a.shift.startsAt, a.shift.endsAt),
        amount: Number(b.amount),
        signaturePng: png,
        signedAt,
      });
    } catch (e) {
      this.logger.warn(`PDF de cuenta ${b.id}: ${(e as Error).message}`);
      throw new BadRequestException('No pudimos usar esa firma. Vuelve a dibujarla.');
    }

    const signatureKey = `cuentas-cobro/${b.id}/firma.png`;
    const documentKey = `cuentas-cobro/${b.id}/cuenta-de-cobro-${b.number}.pdf`;
    await this.storage.put(signatureKey, png, 'image/png');
    await this.storage.put(documentKey, pdf, 'application/pdf');
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.billingStatement.updateMany({
        where: { id, status: BillingStatus.PENDIENTE_FIRMA },
        data: { status: BillingStatus.FIRMADA, signatureKey, documentKey, signedAt },
      });
      if (res.count !== 1) throw new ConflictException('Esta cuenta de cobro ya está firmada');
      await this.audit.log({ userId: user.id, action: 'BILLING_SIGNED', entity: 'BillingStatement', entityId: id, metadata: { assignmentId: a.id, amount: Number(b.amount) }, meta }, tx);
    });
    void this.notifications.notify({
      userId: a.shift.company.userId,
      type: 'CUENTA_COBRO_FIRMADA',
      title: 'Cuenta de cobro recibida',
      body: `${a.person.firstName} ${a.person.lastName.charAt(0)}. firmó su cuenta de cobro por ${money(Number(b.amount))} de "${a.shift.title}". Elige cómo harás el pago.`,
      data: { billingId: id, shiftId: a.shift.id },
      email: true,
    });
    return this.get(user, id);
  }

  /** La empresa elige el medio de pago (se puede cambiar mientras no haya cerrado). */
  async choosePayment(user: AuthUser, id: string, method: PaymentMethod, meta: RequestMeta) {
    const b = await this.load(user, id);
    if (b.status !== BillingStatus.FIRMADA) {
      throw new ConflictException(b.status === BillingStatus.PENDIENTE_FIRMA ? 'La persona aún no ha firmado la cuenta de cobro' : 'El pago ya fue informado');
    }
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.billingStatement.updateMany({ where: { id, status: BillingStatus.FIRMADA }, data: { paymentMethod: method, paymentMethodAt: new Date() } });
      if (res.count !== 1) throw new ConflictException('El pago ya fue informado');
      await this.audit.log({ userId: user.id, action: 'BILLING_PAYMENT_METHOD', entity: 'BillingStatement', entityId: id, metadata: { method }, meta }, tx);
    });
    return this.get(user, id);
  }

  /** La empresa cierra el resumen: se pide a la persona confirmar si recibió el pago. */
  async close(user: AuthUser, id: string, meta: RequestMeta) {
    const b = await this.load(user, id);
    if (b.status !== BillingStatus.FIRMADA) throw new ConflictException('Esta cuenta de cobro no se puede cerrar ahora');
    if (!b.paymentMethod) throw new ConflictException('Primero elige cómo harás el pago');
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.billingStatement.updateMany({ where: { id, status: BillingStatus.FIRMADA, paymentMethod: { not: null } }, data: { status: BillingStatus.PAGO_INFORMADO, closedAt: new Date() } });
      if (res.count !== 1) throw new ConflictException('Esta cuenta de cobro no se puede cerrar ahora');
      await this.audit.log({ userId: user.id, action: 'BILLING_CLOSED', entity: 'BillingStatement', entityId: id, metadata: { method: b.paymentMethod }, meta }, tx);
    });
    const { assignment: a } = b;
    void this.notifications.notify({
      userId: a.person.userId,
      type: 'CONFIRMAR_PAGO',
      title: '¿Recibiste tu pago?',
      body: `${a.shift.company.tradeName} informó el pago de ${money(Number(b.amount))} por ${PAYMENT_LABEL[b.paymentMethod]} de "${a.shift.title}". Confírmalo.`,
      data: { billingId: id, shiftId: a.shift.id },
      email: true,
    });
    return this.get(user, id);
  }

  /** La persona confirma que recibió el pago (también si antes había reportado que no). */
  async confirmPayment(user: AuthUser, id: string, meta: RequestMeta) {
    const b = await this.load(user, id);
    const from: BillingStatus[] = [BillingStatus.PAGO_INFORMADO, BillingStatus.PAGO_NO_RECIBIDO];
    if (!from.includes(b.status)) throw new ConflictException(b.status === BillingStatus.PAGO_CONFIRMADO ? 'Ya confirmaste este pago' : 'La empresa aún no ha informado el pago');
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.billingStatement.updateMany({ where: { id, status: { in: from } }, data: { status: BillingStatus.PAGO_CONFIRMADO, paymentConfirmedAt: new Date() } });
      if (res.count !== 1) throw new ConflictException('Ya confirmaste este pago');
      await this.audit.log({ userId: user.id, action: 'BILLING_PAYMENT_CONFIRMED', entity: 'BillingStatement', entityId: id, meta }, tx);
    });
    const { assignment: a } = b;
    void this.notifications.notify({
      userId: a.shift.company.userId,
      type: 'PAGO_CONFIRMADO',
      title: 'Pago confirmado',
      body: `${a.person.firstName} ${a.person.lastName.charAt(0)}. confirmó que recibió el pago de "${a.shift.title}".`,
      data: { billingId: id, shiftId: a.shift.id },
    });
    return this.get(user, id);
  }

  /** La persona reporta que no recibió el pago: se envía la solicitud de pago al correo registrado por la empresa. */
  async reportUnpaid(user: AuthUser, id: string, message: string, meta: RequestMeta) {
    const b = await this.load(user, id);
    if (b.status !== BillingStatus.PAGO_INFORMADO) {
      throw new ConflictException(b.status === BillingStatus.PAGO_NO_RECIBIDO ? 'Ya enviaste la solicitud de pago' : 'La empresa aún no ha informado el pago');
    }
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.billingStatement.updateMany({
        where: { id, status: BillingStatus.PAGO_INFORMADO },
        data: { status: BillingStatus.PAGO_NO_RECIBIDO, paymentDisputedAt: new Date(), disputeMessage: message },
      });
      if (res.count !== 1) throw new ConflictException('Ya enviaste la solicitud de pago');
      await this.audit.log({ userId: user.id, action: 'BILLING_PAYMENT_NOT_RECEIVED', entity: 'BillingStatement', entityId: id, metadata: { method: b.paymentMethod }, meta }, tx);
    });

    const { assignment: a } = b;
    const name = `${a.person.firstName} ${a.person.lastName}`;
    const web = this.config.get<string>('WEB_URL') ?? '';
    let emailSent = true;
    try {
      await this.notifications.sendEmail({
        to: a.shift.company.corporateEmail,
        replyTo: user.email,
        subject: `Turnea · Solicitud de pago - Cuenta de cobro No. ${b.number}`,
        text: [
          `Hola, ${a.shift.company.tradeName}:`,
          '',
          `${name} (${a.person.documentType} ${a.person.documentNumber}) informa que NO ha recibido el pago de la cuenta de cobro No. ${b.number}.`,
          '',
          `Turno: ${a.shift.title}`,
          `Fecha: ${a.shift.startsAt.toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long', timeStyle: 'short' })}`,
          `Valor: ${money(Number(b.amount))}`,
          `Medio de pago informado: ${b.paymentMethod ? PAYMENT_LABEL[b.paymentMethod] : '-'}`,
          '',
          'Mensaje de la persona:',
          message,
          '',
          `Contacto: ${a.person.phone} · ${user.email} (puedes responder este correo).`,
          `Cuenta de cobro: ${web}/empresa/cuentas/${b.id}`,
        ].join('\n'),
      });
    } catch (e) {
      emailSent = false;
      this.logger.warn(`Solicitud de pago ${b.id}: ${(e as Error).message}`);
    }
    void this.notifications.notify({
      userId: a.shift.company.userId,
      type: 'PAGO_NO_RECIBIDO',
      title: 'Pago no recibido',
      body: `${a.person.firstName} ${a.person.lastName.charAt(0)}. reporta que no recibió el pago de ${money(Number(b.amount))} de "${a.shift.title}". Te enviamos su solicitud por correo.`,
      data: { billingId: id, shiftId: a.shift.id },
    });
    return { ...(await this.get(user, id)), emailSent };
  }

  /** Calificación en estrellas (1 a 5) y reseña opcional. La reseña pasa por moderación antes de publicarse. */
  async rate(user: AuthUser, id: string, score: number, comment: string | undefined, meta: RequestMeta) {
    const b = await this.load(user, id);
    const view = this.present(user, b);
    if (view.myRating) throw new ConflictException('Ya calificaste este turno');
    if (!view.actions.rate) {
      throw new ConflictException(user.role === Role.EMPRESA ? 'Primero elige cómo harás el pago' : 'Primero confirma si recibiste el pago');
    }
    const { assignment: a } = b;
    const isCompany = user.role === Role.EMPRESA;
    const rateeUserId = isCompany ? a.person.userId : a.shift.company.userId;
    try {
      await this.prisma.$transaction(async (tx) => {
        const rating = await tx.rating.create({
          data: {
            assignmentId: a.id,
            direction: isCompany ? RatingDirection.EMPRESA_A_PERSONA : RatingDirection.PERSONA_A_EMPRESA,
            raterUserId: user.id,
            rateeUserId,
            score,
            ...(comment ? { comment: { create: { body: comment } } } : {}),
          },
        });
        const agg = await tx.rating.aggregate({ where: { rateeUserId }, _avg: { score: true }, _count: true });
        const data = { ratingAvg: agg._avg.score ?? 0, ratingCount: agg._count };
        if (isCompany) await tx.personProfile.update({ where: { userId: rateeUserId }, data });
        else await tx.company.update({ where: { userId: rateeUserId }, data });
        await this.audit.log({ userId: user.id, action: 'RATING_CREATED', entity: 'Rating', entityId: rating.id, metadata: { billingId: id, score, withComment: !!comment }, meta }, tx);
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Ya calificaste este turno');
      throw e;
    }
    return this.get(user, id);
  }
}
