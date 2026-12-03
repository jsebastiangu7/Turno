import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiConflictResponse, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser, type AuthUser } from '../common/decorators/current-user.decorator.js';
import { ReqMeta, type RequestMeta } from '../common/decorators/request-meta.decorator.js';
import { HiringService } from './hiring.service.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value);

class CreateCounterOfferDto {
  @ApiProperty({ example: 140000, description: 'Valor propuesto en COP' }) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1000) @Max(100_000_000) proposedAmount: number;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(300) message?: string;
}

class ReasonDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(300) reason?: string;
}

class AssignmentsQueryDto {
  @ApiPropertyOptional({ enum: ['proximos', 'historial'] }) @IsOptional() @IsIn(['proximos', 'historial']) view?: string;
}

@ApiTags('contratación')
@ApiBearerAuth()
@Controller()
export class HiringController {
  constructor(private readonly hiring: HiringService) {}

  // ───── Persona ─────
  @Roles(Role.PERSONA)
  @Post('shifts/:id/accept')
  @ApiOperation({ summary: 'Aceptar un turno al valor publicado (ocupa un cupo de forma atómica)' })
  @ApiConflictResponse({ description: 'El cupo acaba de ser ocupado, el turno ya no está disponible o se cruza con otro' })
  accept(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.hiring.accept(u, id, meta);
  }

  @Roles(Role.PERSONA)
  @Post('shifts/:id/counter-offers')
  @ApiOperation({ summary: 'Proponer otro valor (solo turnos negociables)' })
  counterOffer(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateCounterOfferDto, @ReqMeta() meta: RequestMeta) {
    return this.hiring.createCounterOffer(u, id, dto.proposedAmount, dto.message, meta);
  }

  @Roles(Role.PERSONA)
  @Post('counter-offers/:id/withdraw')
  @HttpCode(200)
  withdraw(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.hiring.withdrawCounterOffer(u, id, meta);
  }

  @Roles(Role.PERSONA)
  @Get('counter-offers/me')
  myCounterOffers(@CurrentUser() u: AuthUser) {
    return this.hiring.myCounterOffers(u);
  }

  @Roles(Role.PERSONA)
  @Get('assignments/me')
  @ApiOperation({ summary: 'Mis turnos aceptados (próximos o historial)' })
  myAssignments(@CurrentUser() u: AuthUser, @Query() q: AssignmentsQueryDto) {
    return this.hiring.myAssignments(u, q.view ?? 'proximos');
  }

  @Roles(Role.PERSONA)
  @Post('assignments/:id/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancelar mi participación (libera el cupo)' })
  cancelAssignment(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto, @ReqMeta() meta: RequestMeta) {
    return this.hiring.cancelAssignment(u, id, dto.reason, meta);
  }

  // ───── Empresa ─────
  @Roles(Role.EMPRESA)
  @Post('counter-offers/:id/accept')
  @HttpCode(200)
  @ApiOperation({ summary: 'Aceptar contraoferta (ocupa un cupo de forma atómica)' })
  acceptOffer(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.hiring.acceptCounterOffer(u, id, meta);
  }

  @Roles(Role.EMPRESA)
  @Post('counter-offers/:id/reject')
  @HttpCode(200)
  rejectOffer(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto, @ReqMeta() meta: RequestMeta) {
    return this.hiring.rejectCounterOffer(u, id, dto.reason, meta);
  }

  // ───── Ambos ─────
  @Get('counter-offers/:id/history')
  @ApiOperation({ summary: 'Historial de una contraoferta' })
  history(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.hiring.counterOfferHistory(u, id);
  }
}
