import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser, type AuthUser } from '../common/decorators/current-user.decorator.js';
import { ReqMeta, type RequestMeta } from '../common/decorators/request-meta.decorator.js';
import { ShiftsService } from './shifts.service.js';
import { AdminShiftsQueryDto, CreateShiftDto, MyShiftsQueryDto, SearchShiftsDto, UpdateShiftDto } from './dto/shift.dto.js';

class CancelShiftDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

@ApiTags('shifts')
@ApiBearerAuth()
@Controller('shifts')
export class ShiftsController {
  constructor(private readonly shifts: ShiftsService) {}

  // ───── Empresa ─────
  @Roles(Role.EMPRESA)
  @Post()
  @ApiOperation({ summary: 'Crear turno (con uno o varios cupos y ubicación propia)' })
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateShiftDto, @ReqMeta() meta: RequestMeta) {
    return this.shifts.create(u, dto, meta);
  }

  @Roles(Role.EMPRESA)
  @Get('mine')
  @ApiOperation({ summary: 'Turnos de mi empresa con resumen de cupos' })
  mine(@CurrentUser() u: AuthUser, @Query() q: MyShiftsQueryDto) {
    return this.shifts.mine(u, q);
  }

  @Roles(Role.EMPRESA)
  @Patch(':id')
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateShiftDto, @ReqMeta() meta: RequestMeta) {
    return this.shifts.update(u, id, dto, meta);
  }

  @Roles(Role.EMPRESA)
  @Post(':id/publish')
  publish(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.shifts.publish(u, id, meta);
  }

  @Roles(Role.EMPRESA)
  @Post(':id/cancel')
  cancel(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelShiftDto, @ReqMeta() meta: RequestMeta) {
    return this.shifts.cancel(u, id, dto.reason, meta);
  }

  @Roles(Role.EMPRESA)
  @Get(':id/candidates')
  @ApiOperation({ summary: 'Candidatos elegibles por ranking (radio progresivo desde la ubicación del turno)' })
  candidates(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.shifts.candidates(u, id);
  }

  // ───── Persona ─────
  @Roles(Role.PERSONA)
  @Get('nearby')
  @ApiOperation({ summary: 'Turnos disponibles cerca de ti (radio progresivo + ranking)' })
  nearby(@CurrentUser() u: AuthUser) {
    return this.shifts.nearby(u);
  }

  @Roles(Role.PERSONA)
  @Get('search')
  @ApiOperation({ summary: 'Buscar y filtrar turnos (ordenados por ranking; la distancia no excluye)' })
  search(@CurrentUser() u: AuthUser, @Query() q: SearchShiftsDto) {
    return this.shifts.search(u, q);
  }

  // ───── Admin ─────
  @Roles(Role.ADMINISTRADOR)
  @Get('admin/all')
  @ApiOperation({ summary: 'Consultar turnos (administrador)' })
  adminList(@Query() q: AdminShiftsQueryDto) {
    return this.shifts.adminList(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle del turno según el rol' })
  detail(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.shifts.detail(u, id);
  }
}
