import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RequestMeta } from '../common/decorators/request-meta.decorator.js';

export interface AuditEntry {
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
  meta?: RequestMeta;
}

type Tx = Prisma.TransactionClient | PrismaService;

/** Registro de auditoría de acciones críticas (AuditLog). */
@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');

  constructor(private readonly prisma: PrismaService) {}

  /** Registra la acción. Si se pasa `tx`, queda dentro de la misma transacción del cambio auditado. */
  async log(entry: AuditEntry, tx: Tx = this.prisma): Promise<void> {
    try {
      await tx.auditLog.create({
        data: {
          userId: entry.userId ?? null,
          action: entry.action,
          entity: entry.entity,
          entityId: entry.entityId ?? null,
          metadata: entry.metadata,
          ip: entry.meta?.ip,
          userAgent: entry.meta?.userAgent,
        },
      });
    } catch (err) {
      if (tx !== this.prisma) throw err;
      this.logger.error(
        `No se pudo registrar auditoría ${entry.action}`,
        err as Error,
      );
    }
  }

  async list(q: {
    page: number;
    pageSize: number;
    action?: string;
    entity?: string;
    userId?: string;
    entityId?: string;
  }) {
    const where: Prisma.AuditLogWhereInput = {
      action: q.action,
      entity: q.entity,
      userId: q.userId,
      entityId: q.entityId,
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: { user: { select: { email: true, role: true } } },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }
}
