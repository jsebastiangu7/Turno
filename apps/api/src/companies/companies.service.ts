import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from '../auth/auth.service.js';
import { PasswordService } from '../auth/password.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ValidationService } from '../documents/validation.service.js';
import { pointSql } from '../common/utils/geo.js';
import { isValidNit } from '../common/utils/nit.js';
import type { RequestMeta } from '../common/decorators/request-meta.decorator.js';
import type {
  RegisterCompanyDto,
  UpdateCompanyDto,
} from './dto/company.dto.js';

export const COMPANY_SELECT = {
  id: true,
  legalName: true,
  tradeName: true,
  nit: true,
  verificationDigit: true,
  companyType: true,
  economicActivity: true,
  address: true,
  city: true,
  phone: true,
  corporateEmail: true,
  website: true,
  contactName: true,
  contactPhone: true,
  contactEmail: true,
  validationStatus: true,
  ratingAvg: true,
  ratingCount: true,
  createdAt: true,
  sector: { select: { id: true, name: true } },
  legalRepresentative: {
    select: {
      fullName: true,
      documentType: true,
      documentNumber: true,
      email: true,
      phone: true,
    },
  },
  user: { select: { id: true, email: true, isActive: true } },
} satisfies Prisma.CompanySelect;

@Injectable()
export class CompaniesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly passwords: PasswordService,
    private readonly notifications: NotificationsService,
    private readonly validation: ValidationService,
  ) {}

  async register(dto: RegisterCompanyDto, meta: RequestMeta) {
    if (!dto.acceptTerms)
      throw new BadRequestException(
        'Debes aceptar los términos y la política de datos',
      );
    if (!isValidNit(dto.nit, dto.verificationDigit)) {
      throw new BadRequestException(
        'El dígito de verificación no corresponde al NIT',
      );
    }
    const [emailTaken, nitTaken, sector] = await Promise.all([
      this.prisma.user.findUnique({ where: { email: dto.email } }),
      this.prisma.company.findUnique({ where: { nit: dto.nit } }),
      this.prisma.sector.findFirst({
        where: { id: dto.sectorId, isActive: true },
      }),
    ]);
    if (emailTaken)
      throw new ConflictException('Ya existe una cuenta con este correo');
    if (nitTaken)
      throw new ConflictException(
        'Ya existe una empresa registrada con este NIT',
      );
    if (!sector) throw new BadRequestException('Sector no válido');
    const passwordHash = await this.passwords.hash(dto.password);

    const { user, tokens } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: dto.email, passwordHash, role: Role.EMPRESA },
      });
      const company = await tx.company.create({
        data: {
          userId: user.id,
          legalName: dto.legalName,
          tradeName: dto.tradeName,
          nit: dto.nit,
          verificationDigit: dto.verificationDigit,
          companyType: dto.companyType,
          economicActivity: dto.economicActivity,
          sectorId: dto.sectorId,
          address: dto.address,
          city: dto.city,
          phone: dto.phone,
          corporateEmail: dto.corporateEmail,
          website: dto.website,
          contactName: dto.contactName,
          contactPhone: dto.contactPhone,
          contactEmail: dto.contactEmail,
          legalRepresentative: {
            create: {
              ...dto.legalRepresentative,
              documentNumber:
                dto.legalRepresentative.documentNumber.toUpperCase(),
            },
          },
        },
      });
      await tx.$executeRaw`UPDATE companies SET location = ${pointSql(dto.location)} WHERE id = ${company.id}::uuid`;
      await this.validation.recompute(user.id, tx);
      await this.audit.log(
        {
          userId: user.id,
          action: 'REGISTER_COMPANY',
          entity: 'Company',
          entityId: company.id,
          metadata: { nit: dto.nit },
          meta,
        },
        tx,
      );
      const tokens = await this.auth.issueTokens(user, randomUUID(), meta, tx);
      return { user, tokens };
    });

    void this.notifications.notify({
      userId: user.id,
      type: 'REGISTRO',
      title: `¡Bienvenidos a Turnea, ${dto.tradeName}!`,
      body: 'Carga los documentos de la empresa para validarla y empezar a publicar turnos.',
      email: true,
    });
    return { tokens, user: this.auth.publicUser(user) };
  }

  async me(userId: string) {
    const c = await this.prisma.company.findUnique({
      where: { userId },
      select: COMPANY_SELECT,
    });
    if (!c) throw new NotFoundException('Empresa no encontrada');
    const [row] = await this.prisma.$queryRaw<
      { has: boolean }[]
    >`SELECT location IS NOT NULL AS has FROM companies WHERE id = ${c.id}::uuid`;
    return { ...c, hasLocation: row?.has ?? false };
  }

  async update(userId: string, dto: UpdateCompanyDto, meta: RequestMeta) {
    const company = await this.prisma.company.findUniqueOrThrow({
      where: { userId },
    });
    if (dto.sectorId) {
      const s = await this.prisma.sector.findFirst({
        where: { id: dto.sectorId, isActive: true },
      });
      if (!s) throw new BadRequestException('Sector no válido');
    }
    await this.prisma.company.update({ where: { id: company.id }, data: dto });
    await this.audit.log({
      userId,
      action: 'COMPANY_UPDATED',
      entity: 'Company',
      entityId: company.id,
      metadata: { fields: Object.keys(dto) },
      meta,
    });
    return this.me(userId);
  }
}
