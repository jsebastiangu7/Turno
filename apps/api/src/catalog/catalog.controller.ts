import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DocumentAppliesTo, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator.js';
import {
  ReqMeta,
  type RequestMeta,
} from '../common/decorators/request-meta.decorator.js';
import {
  CatalogItemDto,
  DocumentTypeDto,
  UpdateCatalogItemDto,
  UpdateDocumentTypeDto,
} from './catalog.dto.js';

/** Catálogos configurables desde administración: sectores, beneficios y tipos de documento. */
@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ───── Lectura pública (formularios de registro y publicación) ─────
  @Public()
  @Get('sectors')
  @ApiOperation({ summary: 'Sectores activos' })
  sectors() {
    return this.prisma.sector.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
  }

  @Public()
  @Get('benefits')
  @ApiOperation({ summary: 'Beneficios activos' })
  benefits() {
    return this.prisma.benefit.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
  }

  @Public()
  @Get('document-types')
  @ApiOperation({ summary: 'Tipos de documento activos' })
  documentTypes(@Query('appliesTo') appliesTo?: DocumentAppliesTo) {
    return this.prisma.documentType.findMany({
      where: {
        isActive: true,
        ...(appliesTo && appliesTo in DocumentAppliesTo ? { appliesTo } : {}),
      },
      orderBy: [{ isRequired: 'desc' }, { name: 'asc' }],
    });
  }

  // ───── Administración ─────
  @ApiBearerAuth()
  @Roles(Role.ADMINISTRADOR)
  @Get('admin/catalog')
  @ApiOperation({ summary: 'Todos los catálogos, incluidos inactivos' })
  async all() {
    const [sectors, benefits, documentTypes] = await Promise.all([
      this.prisma.sector.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.benefit.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.documentType.findMany({
        orderBy: [{ appliesTo: 'asc' }, { name: 'asc' }],
      }),
    ]);
    return { sectors, benefits, documentTypes };
  }

  @ApiBearerAuth()
  @Roles(Role.ADMINISTRADOR)
  @Post('admin/sectors')
  async createSector(
    @Body() dto: CatalogItemDto,
    @CurrentUser() u: AuthUser,
    @ReqMeta() meta: RequestMeta,
  ) {
    const s = await this.prisma.sector.create({ data: dto });
    await this.audit.log({
      userId: u.id,
      action: 'SECTOR_CREATED',
      entity: 'Sector',
      entityId: s.id,
      metadata: { ...dto },
      meta,
    });
    return s;
  }

  @ApiBearerAuth()
  @Roles(Role.ADMINISTRADOR)
  @Patch('admin/sectors/:id')
  async updateSector(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
    @CurrentUser() u: AuthUser,
    @ReqMeta() meta: RequestMeta,
  ) {
    const s = await this.prisma.sector.update({ where: { id }, data: dto });
    await this.audit.log({
      userId: u.id,
      action: 'SECTOR_UPDATED',
      entity: 'Sector',
      entityId: id,
      metadata: { ...dto },
      meta,
    });
    return s;
  }

  @ApiBearerAuth()
  @Roles(Role.ADMINISTRADOR)
  @Post('admin/benefits')
  async createBenefit(
    @Body() dto: CatalogItemDto,
    @CurrentUser() u: AuthUser,
    @ReqMeta() meta: RequestMeta,
  ) {
    const b = await this.prisma.benefit.create({ data: dto });
    await this.audit.log({
      userId: u.id,
      action: 'BENEFIT_CREATED',
      entity: 'Benefit',
      entityId: b.id,
      metadata: { ...dto },
      meta,
    });
    return b;
  }

  @ApiBearerAuth()
  @Roles(Role.ADMINISTRADOR)
  @Patch('admin/benefits/:id')
  async updateBenefit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
    @CurrentUser() u: AuthUser,
    @ReqMeta() meta: RequestMeta,
  ) {
    const b = await this.prisma.benefit.update({ where: { id }, data: dto });
    await this.audit.log({
      userId: u.id,
      action: 'BENEFIT_UPDATED',
      entity: 'Benefit',
      entityId: id,
      metadata: { ...dto },
      meta,
    });
    return b;
  }

  @ApiBearerAuth()
  @Roles(Role.ADMINISTRADOR)
  @Post('admin/document-types')
  async createDocType(
    @Body() dto: DocumentTypeDto,
    @CurrentUser() u: AuthUser,
    @ReqMeta() meta: RequestMeta,
  ) {
    const d = await this.prisma.documentType.create({ data: dto });
    await this.audit.log({
      userId: u.id,
      action: 'DOCUMENT_TYPE_CREATED',
      entity: 'DocumentType',
      entityId: d.id,
      metadata: { code: dto.code },
      meta,
    });
    return d;
  }

  @ApiBearerAuth()
  @Roles(Role.ADMINISTRADOR)
  @Patch('admin/document-types/:id')
  async updateDocType(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDocumentTypeDto,
    @CurrentUser() u: AuthUser,
    @ReqMeta() meta: RequestMeta,
  ) {
    const d = await this.prisma.documentType.update({
      where: { id },
      data: dto,
    });
    await this.audit.log({
      userId: u.id,
      action: 'DOCUMENT_TYPE_UPDATED',
      entity: 'DocumentType',
      entityId: id,
      metadata: { ...dto },
      meta,
    });
    return d;
  }
}
