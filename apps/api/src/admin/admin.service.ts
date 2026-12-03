import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, ValidationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ValidationService } from '../documents/validation.service.js';
import { COMPANY_SELECT } from '../companies/companies.service.js';
import { PERSON_SELECT } from '../persons/persons.service.js';
import type { AuthUser } from '../common/decorators/current-user.decorator.js';
import type { RequestMeta } from '../common/decorators/request-meta.decorator.js';
import type {
  AdminListQueryDto,
  AdminUpdateCompanyDto,
  AdminUpdatePersonDto,
} from './admin.dto.js';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly validation: ValidationService,
  ) {}

  async stats() {
    const [
      persons,
      companies,
      pendingDocs,
      pendingComments,
      byPerson,
      byCompany,
      shifts,
      openShifts,
    ] = await Promise.all([
      this.prisma.personProfile.count(),
      this.prisma.company.count(),
      this.prisma.document.count({
        where: { isCurrent: true, status: 'PENDIENTE' },
      }),
      this.prisma.ratingComment.count({
        where: { status: 'PENDIENTE_MODERACION' },
      }),
      this.prisma.personProfile.groupBy({
        by: ['validationStatus'],
        _count: true,
      }),
      this.prisma.company.groupBy({ by: ['validationStatus'], _count: true }),
      this.prisma.shift.count(),
      this.prisma.shift.count({
        where: { status: { in: ['PUBLICADO', 'ABIERTO'] } },
      }),
    ]);
    const toMap = (
      rows: { validationStatus: ValidationStatus; _count: number }[],
    ) => Object.fromEntries(rows.map((r) => [r.validationStatus, r._count]));
    return {
      persons,
      companies,
      pendingDocuments: pendingDocs,
      pendingComments,
      personsByStatus: toMap(byPerson),
      companiesByStatus: toMap(byCompany),
      shifts,
      openShifts,
    };
  }

  // ───── Empresas ─────
  async listCompanies(q: AdminListQueryDto) {
    const where: Prisma.CompanyWhereInput = {
      validationStatus: q.validationStatus,
      city: q.city ? { contains: q.city, mode: 'insensitive' } : undefined,
      user: q.isActive === undefined ? undefined : { isActive: q.isActive },
      ...(q.q
        ? {
            OR: [
              { legalName: { contains: q.q, mode: 'insensitive' } },
              { tradeName: { contains: q.q, mode: 'insensitive' } },
              { nit: { contains: q.q.replace(/\D/g, '') || q.q } },
              { user: { email: { contains: q.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.company.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        select: {
          id: true,
          legalName: true,
          tradeName: true,
          nit: true,
          verificationDigit: true,
          city: true,
          validationStatus: true,
          ratingAvg: true,
          ratingCount: true,
          createdAt: true,
          sector: { select: { name: true } },
          user: { select: { id: true, email: true, isActive: true } },
        },
      }),
      this.prisma.company.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async companyDetail(id: string) {
    const company = await this.prisma.company.findUnique({
      where: { id },
      select: COMPANY_SELECT,
    });
    if (!company) throw new NotFoundException('Empresa no encontrada');
    const [documents, history, shifts] = await Promise.all([
      this.documentsOf(company.user.id),
      this.historyOf([company.user.id, company.id]),
      this.prisma.shift.findMany({
        where: { companyId: id },
        orderBy: { startsAt: 'desc' },
        take: 20,
        select: {
          id: true,
          title: true,
          status: true,
          startsAt: true,
          requiredSlots: true,
          filledSlots: true,
        },
      }),
    ]);
    return { ...company, documents, history, shifts };
  }

  async updateCompany(
    admin: AuthUser,
    id: string,
    dto: AdminUpdateCompanyDto,
    meta: RequestMeta,
  ) {
    await this.prisma.company.update({ where: { id }, data: dto });
    await this.audit.log({
      userId: admin.id,
      action: 'ADMIN_COMPANY_UPDATED',
      entity: 'Company',
      entityId: id,
      metadata: { fields: Object.keys(dto) },
      meta,
    });
    return this.companyDetail(id);
  }

  // ───── Personas ─────
  async listPersons(q: AdminListQueryDto) {
    const where: Prisma.PersonProfileWhereInput = {
      validationStatus: q.validationStatus,
      city: q.city ? { contains: q.city, mode: 'insensitive' } : undefined,
      user: q.isActive === undefined ? undefined : { isActive: q.isActive },
      ...(q.q
        ? {
            OR: [
              { firstName: { contains: q.q, mode: 'insensitive' } },
              { lastName: { contains: q.q, mode: 'insensitive' } },
              { documentNumber: { contains: q.q, mode: 'insensitive' } },
              { user: { email: { contains: q.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.personProfile.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          documentType: true,
          documentNumber: true,
          city: true,
          occupation: true,
          validationStatus: true,
          ratingAvg: true,
          ratingCount: true,
          createdAt: true,
          user: { select: { id: true, email: true, isActive: true } },
        },
      }),
      this.prisma.personProfile.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async personDetail(id: string) {
    const person = await this.prisma.personProfile.findUnique({
      where: { id },
      select: PERSON_SELECT,
    });
    if (!person) throw new NotFoundException('Persona no encontrada');
    const [documents, history, assignments] = await Promise.all([
      this.documentsOf(person.user.id),
      this.historyOf([person.user.id, person.id]),
      this.prisma.shiftAssignment.findMany({
        where: { personId: id },
        orderBy: { acceptedAt: 'desc' },
        take: 20,
        select: {
          id: true,
          status: true,
          agreedAmount: true,
          acceptedAt: true,
          shift: {
            select: {
              id: true,
              title: true,
              startsAt: true,
              company: { select: { tradeName: true } },
            },
          },
        },
      }),
    ]);
    const { photoKey, sectors, ...rest } = person;
    return {
      ...rest,
      hasPhoto: !!photoKey,
      sectors: sectors.map((s) => s.sector),
      documents,
      history,
      assignments,
    };
  }

  async updatePerson(
    admin: AuthUser,
    id: string,
    dto: AdminUpdatePersonDto,
    meta: RequestMeta,
  ) {
    await this.prisma.personProfile.update({ where: { id }, data: dto });
    await this.audit.log({
      userId: admin.id,
      action: 'ADMIN_PERSON_UPDATED',
      entity: 'PersonProfile',
      entityId: id,
      metadata: { fields: Object.keys(dto) },
      meta,
    });
    return this.personDetail(id);
  }

  // ───── Cuentas ─────
  async setActive(
    admin: AuthUser,
    userId: string,
    isActive: boolean,
    reason: string | undefined,
    meta: RequestMeta,
  ) {
    if (userId === admin.id)
      throw new BadRequestException('No puedes desactivar tu propia cuenta');
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { isActive },
    });
    if (!isActive) {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await this.audit.log({
      userId: admin.id,
      action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      entity: 'User',
      entityId: userId,
      metadata: { reason: reason ?? null },
      meta,
    });
    return { id: user.id, isActive: user.isActive };
  }

  /** Suspensión administrativa: bloquea las funciones que requieren validación. */
  async suspend(
    admin: AuthUser,
    kind: 'person' | 'company',
    id: string,
    reason: string,
    meta: RequestMeta,
  ) {
    const userId = await this.ownerOf(kind, id);
    if (kind === 'person')
      await this.prisma.personProfile.update({
        where: { id },
        data: { validationStatus: ValidationStatus.SUSPENDIDO },
      });
    else
      await this.prisma.company.update({
        where: { id },
        data: { validationStatus: ValidationStatus.SUSPENDIDO },
      });
    await this.audit.log({
      userId: admin.id,
      action: 'PROFILE_SUSPENDED',
      entity: kind === 'person' ? 'PersonProfile' : 'Company',
      entityId: id,
      metadata: { reason },
      meta,
    });
    void this.notifications.notify({
      userId,
      type: 'CUENTA_SUSPENDIDA',
      title: 'Tu cuenta fue suspendida',
      body: `Motivo: ${reason}. Contacta a soporte para más información.`,
      email: true,
    });
    return { validationStatus: ValidationStatus.SUSPENDIDO };
  }

  async reinstate(
    admin: AuthUser,
    kind: 'person' | 'company',
    id: string,
    meta: RequestMeta,
  ) {
    const userId = await this.ownerOf(kind, id);
    // Se levanta la suspensión y el estado se recalcula con los documentos vigentes
    if (kind === 'person')
      await this.prisma.personProfile.update({
        where: { id },
        data: { validationStatus: ValidationStatus.EN_REVISION },
      });
    else
      await this.prisma.company.update({
        where: { id },
        data: { validationStatus: ValidationStatus.EN_REVISION },
      });
    const status = await this.validation.recompute(userId);
    await this.audit.log({
      userId: admin.id,
      action: 'PROFILE_REINSTATED',
      entity: kind === 'person' ? 'PersonProfile' : 'Company',
      entityId: id,
      metadata: { status },
      meta,
    });
    return { validationStatus: status };
  }

  async listUsers(q: {
    page: number;
    pageSize: number;
    q?: string;
    role?: Role;
  }) {
    const where: Prisma.UserWhereInput = {
      role: q.role,
      ...(q.q ? { email: { contains: q.q, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          person: { select: { id: true } },
          company: { select: { id: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  private async ownerOf(kind: 'person' | 'company', id: string) {
    const row =
      kind === 'person'
        ? await this.prisma.personProfile.findUnique({
            where: { id },
            select: { userId: true },
          })
        : await this.prisma.company.findUnique({
            where: { id },
            select: { userId: true },
          });
    if (!row) throw new NotFoundException('Perfil no encontrado');
    return row.userId;
  }

  private documentsOf(ownerId: string) {
    return this.prisma.document.findMany({
      where: { ownerId },
      orderBy: [{ isCurrent: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        status: true,
        rejectionReason: true,
        version: true,
        isCurrent: true,
        createdAt: true,
        reviewedAt: true,
        documentType: { select: { name: true, isRequired: true } },
        reviewedBy: { select: { email: true } },
      },
    });
  }

  private historyOf(ids: string[]) {
    return this.prisma.auditLog.findMany({
      where: { OR: [{ entityId: { in: ids } }, { userId: ids[0] }] },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        action: true,
        entity: true,
        createdAt: true,
        metadata: true,
        user: { select: { email: true, role: true } },
      },
    });
  }
}
