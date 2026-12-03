import { Injectable } from '@nestjs/common';
import {
  DocumentAppliesTo,
  Prisma,
  Role,
  ValidationStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

type Tx = Prisma.TransactionClient;

/**
 * Estado de validación documental de empresas y personas.
 * Regla: solo VALIDADO cuando todos los documentos obligatorios vigentes están APROBADOS.
 * SUSPENDIDO es una decisión administrativa y no se recalcula automáticamente.
 */
@Injectable()
export class ValidationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  static compute(
    required: { id: string }[],
    current: {
      documentTypeId: string;
      status: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
    }[],
  ): ValidationStatus {
    const byType = new Map(current.map((d) => [d.documentTypeId, d.status]));
    const statuses = required.map((t) => byType.get(t.id));
    if (statuses.some((s) => s === 'RECHAZADO'))
      return ValidationStatus.RECHAZADO;
    if (statuses.some((s) => s === undefined))
      return ValidationStatus.PENDIENTE_DOCUMENTACION;
    if (statuses.every((s) => s === 'APROBADO'))
      return ValidationStatus.VALIDADO;
    return ValidationStatus.EN_REVISION;
  }

  /** Recalcula y guarda el estado. Devuelve el estado resultante. */
  async recompute(
    userId: string,
    tx: Tx | PrismaService = this.prisma,
  ): Promise<ValidationStatus | null> {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        person: { select: { id: true, validationStatus: true } },
        company: { select: { id: true, validationStatus: true } },
      },
    });
    if (!user || user.role === Role.ADMINISTRADOR) return null;
    const profile = user.role === Role.PERSONA ? user.person : user.company;
    if (!profile) return null;
    if (profile.validationStatus === ValidationStatus.SUSPENDIDO)
      return profile.validationStatus;

    const appliesTo =
      user.role === Role.PERSONA
        ? DocumentAppliesTo.PERSONA
        : DocumentAppliesTo.EMPRESA;
    const [required, current] = await Promise.all([
      tx.documentType.findMany({
        where: { appliesTo, isRequired: true, isActive: true },
        select: { id: true },
      }),
      tx.document.findMany({
        where: { ownerId: userId, isCurrent: true },
        select: { documentTypeId: true, status: true },
      }),
    ]);
    const next = ValidationService.compute(required, current);
    if (next !== profile.validationStatus) {
      if (user.role === Role.PERSONA)
        await tx.personProfile.update({
          where: { id: profile.id },
          data: { validationStatus: next },
        });
      else
        await tx.company.update({
          where: { id: profile.id },
          data: { validationStatus: next },
        });
      if (next === ValidationStatus.VALIDADO) {
        void this.notifications.notify({
          userId,
          type: 'CUENTA_VALIDADA',
          title: 'Tu cuenta fue validada',
          body:
            user.role === Role.PERSONA
              ? 'Tus documentos fueron aprobados. Ya puedes aceptar turnos.'
              : 'Tus documentos fueron aprobados. Ya puedes publicar turnos.',
          email: true,
        });
      }
    }
    return next;
  }
}
