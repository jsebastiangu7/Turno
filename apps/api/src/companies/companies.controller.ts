import { Body, Controller, Get, Patch, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import type { Response } from 'express';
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
import { SessionCookies } from '../auth/session-cookies.js';
import { CompaniesService } from './companies.service.js';
import { RegisterCompanyDto, UpdateCompanyDto } from './dto/company.dto.js';

@ApiTags('companies')
@Controller('companies')
export class CompaniesController {
  constructor(
    private readonly companies: CompaniesService,
    private readonly cookies: SessionCookies,
  ) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  @ApiOperation({ summary: 'Registro de empresa (inicia sesión al terminar)' })
  async register(
    @Body() dto: RegisterCompanyDto,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { tokens, user } = await this.companies.register(dto, meta);
    return { ...this.cookies.set(res, tokens), user };
  }

  @ApiBearerAuth()
  @Roles(Role.EMPRESA)
  @Get('me')
  @ApiOperation({ summary: 'Mi empresa' })
  me(@CurrentUser() user: AuthUser) {
    return this.companies.me(user.id);
  }

  @ApiBearerAuth()
  @Roles(Role.EMPRESA)
  @Patch('me')
  @ApiOperation({
    summary:
      'Actualizar datos de la empresa (NIT y razón social solo los cambia un administrador)',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateCompanyDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.companies.update(user.id, dto, meta);
  }
}
