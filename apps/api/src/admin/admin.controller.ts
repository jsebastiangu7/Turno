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
import {
  ApiBearerAuth,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator.js';
import {
  ReqMeta,
  type RequestMeta,
} from '../common/decorators/request-meta.decorator.js';
import { PaginationQueryDto } from '../common/dto/pagination.dto.js';
import { AdminService } from './admin.service.js';
import {
  AdminListQueryDto,
  AdminUpdateCompanyDto,
  AdminUpdatePersonDto,
  SetActiveDto,
  SuspendDto,
} from './admin.dto.js';

class UsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: Role }) @IsOptional() @IsEnum(Role) role?: Role;
}

/** Panel administrativo. Todo el controlador exige rol ADMINISTRADOR. */
@ApiTags('admin')
@ApiBearerAuth()
@Roles(Role.ADMINISTRADOR)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Resumen del panel' })
  stats() {
    return this.admin.stats();
  }

  @Get('users')
  users(@Query() q: UsersQueryDto) {
    return this.admin.listUsers(q);
  }

  @Patch('users/:id/active')
  @ApiOperation({ summary: 'Activar o desactivar una cuenta' })
  setActive(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetActiveDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.admin.setActive(u, id, dto.isActive, dto.reason, meta);
  }

  @Get('companies')
  companies(@Query() q: AdminListQueryDto) {
    return this.admin.listCompanies(q);
  }

  @Get('companies/:id')
  company(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.companyDetail(id);
  }

  @Patch('companies/:id')
  updateCompany(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateCompanyDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.admin.updateCompany(u, id, dto, meta);
  }

  @Post('companies/:id/suspend')
  suspendCompany(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspendDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.admin.suspend(u, 'company', id, dto.reason, meta);
  }

  @Post('companies/:id/reinstate')
  reinstateCompany(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.admin.reinstate(u, 'company', id, meta);
  }

  @Get('persons')
  persons(@Query() q: AdminListQueryDto) {
    return this.admin.listPersons(q);
  }

  @Get('persons/:id')
  person(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.personDetail(id);
  }

  @Patch('persons/:id')
  updatePerson(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdatePersonDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.admin.updatePerson(u, id, dto, meta);
  }

  @Post('persons/:id/suspend')
  suspendPerson(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspendDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.admin.suspend(u, 'person', id, dto.reason, meta);
  }

  @Post('persons/:id/reinstate')
  reinstatePerson(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.admin.reinstate(u, 'person', id, meta);
  }
}
