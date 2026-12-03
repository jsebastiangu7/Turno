import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DocumentAppliesTo,
  DocumentStatus,
  Prisma,
  Role,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ValidationService } from './validation.service.js';
import { detectMime, EXTENSION } from '../common/utils/file-signature.js';
import type { AuthUser } from '../common/decorators/current-user.decorator.js';
import type { RequestMeta } from '../common/decorators/request-meta.decorator.js';

export interface UploadedFileLike {
  originalname: string;
  buffer: Buffer;
  size: number;
}

const DOC_SELECT = {
  id: true,
  documentTypeId: true,
  originalName: true,
  sizeBytes: true,
  mimeType: true,
  status: true,
  rejectionReason: true,
  reviewedAt: true,
  version: true,
  isCurrent: true,
  createdAt: true,
} satisfies Prisma.DocumentSelect;

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly validation: ValidationService,
  ) {}

  private appliesTo(role: Role): DocumentAppliesTo {
    if (role === Role.PERSONA) return DocumentAppliesTo.PERSONA;
    if (role === Role.EMPRESA) return DocumentAppliesTo.EMPRESA;
    throw new ForbiddenException(
      'Los administradores no cargan documentos legales',
    );
  }

  /** Carga (o reemplaza) un documento legal. El archivo va a S3; PostgreSQL guarda los metadatos. */
  async upload(
    user: AuthUser,
    documentTypeId: string,
    file: UploadedFileLike | undefined,
    meta: RequestMeta,
  ) {
    if (!file?.buffer?.length)
      throw new BadRequestException('Adjunta un archivo');
    const type = await this.prisma.documentType.findUnique({
      where: { id: documentTypeId },
    });
    if (
      !type ||
      !type.isActive ||
      type.appliesTo !== this.appliesTo(user.role)
    ) {
      throw new BadRequestException(
        'Tipo de documento no válido para tu perfil',
      );
    }
    if (file.size > type.maxSizeBytes) {
      throw new BadRequestException(
        `El archivo supera el máximo de ${Math.round(type.maxSizeBytes / 1048576)} MB`,
      );
    }
    const mime = detectMime(file.buffer);
    if (!mime || !type.allowedMime.includes(mime)) {
      throw new BadRequestException(
        'Formato no permitido. Usa PDF, JPG o PNG.',
      );
    }

    const current = await this.prisma.document.findFirst({
      where: { ownerId: user.id, documentTypeId, isCurrent: true },
    });
    if (current?.status === DocumentStatus.APROBADO) {
      throw new ConflictException(
        'Este documento ya fue aprobado. Si necesitas actualizarlo, contacta a soporte.',
      );
    }

    const key = `documentos/${user.id}/${type.code.toLowerCase()}/${randomUUID()}.${EXTENSION[mime]}`;
    await this.storage.put(key, file.buffer, mime);

    try {
      const doc = await this.prisma.$transaction(async (tx) => {
        const last = await tx.document.findFirst({
          where: { ownerId: user.id, documentTypeId },
          orderBy: { version: 'desc' },
          select: { version: true },
        });
        await tx.document.updateMany({
          where: { ownerId: user.id, documentTypeId, isCurrent: true },
          data: { isCurrent: false },
        });
        const created = await tx.document.create({
          data: {
            ownerId: user.id,
            documentTypeId,
            storageKey: key,
            originalName: file.originalname.slice(0, 200),
            sizeBytes: file.size,
            mimeType: mime,
            uploadedById: user.id,
            version: (last?.version ?? 0) + 1,
          },
          select: DOC_SELECT,
        });
        await this.validation.recompute(user.id, tx);
        await this.audit.log(
          {
            userId: user.id,
            action: current ? 'DOCUMENT_REPLACED' : 'DOCUMENT_UPLOADED',
            entity: 'Document',
            entityId: created.id,
            metadata: {
              type: type.code,
              version: created.version,
              size: file.size,
              mime,
            },
            meta,
          },
          tx,
        );
        return created;
      });
      void this.notifications.notify({
        userId: user.id,
        type: 'DOCUMENTO_RECIBIDO',
        title: 'Documento recibido',
        body: `Recibimos tu ${type.name}. Te avisaremos cuando sea revisado.`,
      });
      void this.notifications.notifyAdmins({
        type: 'DOCUMENTO_POR_REVISAR',
        title: 'Nuevo documento por revisar',
        body: `${type.name} (versión ${doc.version})`,
        data: { documentId: doc.id },
      });
      return doc;
    } catch (e) {
      await this.storage.delete(key).catch(() => undefined);
      throw e;
    }
  }

  /** Documentos del usuario, con los tipos requeridos y su estado actual. */
  async mine(user: AuthUser) {
    const appliesTo = this.appliesTo(user.role);
    const [types, docs] = await Promise.all([
      this.prisma.documentType.findMany({
        where: { appliesTo, isActive: true },
        orderBy: [{ isRequired: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.document.findMany({
        where: { ownerId: user.id },
        orderBy: { version: 'desc' },
        select: DOC_SELECT,
      }),
    ]);
    return types.map((t) => ({
      type: t,
      current:
        docs.find((d) => d.documentTypeId === t.id && d.isCurrent) ?? null,
      history: docs.filter((d) => d.documentTypeId === t.id && !d.isCurrent),
    }));
  }

  /** URL firmada de corta duración. Solo el dueño o un administrador. */
  async downloadUrl(user: AuthUser, id: string, meta: RequestMeta) {
    const doc = await this.prisma.document.findUnique({ where: { id } });
    if (!doc) throw new NotFoundException('Documento no encontrado');
    if (doc.ownerId !== user.id && user.role !== Role.ADMINISTRADOR)
      throw new NotFoundException('Documento no encontrado');
    if (user.role === Role.ADMINISTRADOR) {
      await this.audit.log({
        userId: user.id,
        action: 'DOCUMENT_VIEWED',
        entity: 'Document',
        entityId: id,
        meta,
      });
    }
    return {
      url: await this.storage.signedUrl(doc.storageKey, doc.originalName),
      expiresInSeconds: 300,
    };
  }

  async reviewQueue(q: {
    page: number;
    pageSize: number;
    status?: DocumentStatus;
    appliesTo?: DocumentAppliesTo;
  }) {
    const where: Prisma.DocumentWhereInput = {
      isCurrent: true,
      status: q.status ?? DocumentStatus.PENDIENTE,
      ...(q.appliesTo ? { documentType: { appliesTo: q.appliesTo } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.document.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        select: {
          ...DOC_SELECT,
          documentType: { select: { name: true, code: true, appliesTo: true } },
          owner: {
            select: {
              id: true,
              email: true,
              role: true,
              person: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  documentNumber: true,
                },
              },
              company: { select: { id: true, tradeName: true, nit: true } },
            },
          },
        },
      }),
      this.prisma.document.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  /** Aprobación o rechazo. Solo ADMINISTRADOR (aplicado en el controlador). */
  async review(
    admin: AuthUser,
    id: string,
    decision: 'APROBADO' | 'RECHAZADO',
    reason: string | undefined,
    meta: RequestMeta,
  ) {
    if (decision === 'RECHAZADO' && !reason?.trim())
      throw new BadRequestException('Indica el motivo del rechazo');
    const result = await this.prisma.$transaction(async (tx) => {
      // Solo se revisa la versión vigente y pendiente (evita revisar dos veces en paralelo)
      const res = await tx.document.updateMany({
        where: { id, isCurrent: true, status: DocumentStatus.PENDIENTE },
        data: {
          status: decision,
          rejectionReason: decision === 'RECHAZADO' ? reason!.trim() : null,
          reviewedAt: new Date(),
          reviewedById: admin.id,
        },
      });
      if (res.count !== 1)
        throw new ConflictException(
          'El documento ya fue revisado o fue reemplazado',
        );
      const doc = await tx.document.findUniqueOrThrow({
        where: { id },
        include: { documentType: true },
      });
      await tx.documentReview.create({
        data: {
          documentId: id,
          reviewerId: admin.id,
          decision,
          reason: reason?.trim(),
        },
      });
      const status = await this.validation.recompute(doc.ownerId, tx);
      await this.audit.log(
        {
          userId: admin.id,
          action:
            decision === 'APROBADO' ? 'DOCUMENT_APPROVED' : 'DOCUMENT_REJECTED',
          entity: 'Document',
          entityId: id,
          metadata: {
            owner: doc.ownerId,
            type: doc.documentType.code,
            reason: reason ?? null,
            validationStatus: status,
          },
          meta,
        },
        tx,
      );
      return { doc, status };
    });
    void this.notifications.notify({
      userId: result.doc.ownerId,
      type:
        decision === 'APROBADO' ? 'DOCUMENTO_APROBADO' : 'DOCUMENTO_RECHAZADO',
      title:
        decision === 'APROBADO' ? 'Documento aprobado' : 'Documento rechazado',
      body:
        decision === 'APROBADO'
          ? `Tu ${result.doc.documentType.name} fue aprobado.`
          : `Tu ${result.doc.documentType.name} fue rechazado: ${reason}. Puedes cargar uno nuevo.`,
      email: true,
    });
    return { id, status: decision, validationStatus: result.status };
  }
}
