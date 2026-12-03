import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Put,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator.js';
import {
  ReqMeta,
  type RequestMeta,
} from '../common/decorators/request-meta.decorator.js';
import { LatLngDto } from '../common/dto/location.dto.js';
import { pointSql } from '../common/utils/geo.js';

class UpdateLocationDto extends LatLngDto {
  @ApiProperty() @IsBoolean() consent: boolean;
}

/**
 * Actualización de ubicación con consentimiento explícito.
 * Las coordenadas se guardan en PostGIS y nunca se devuelven al cliente.
 */
@ApiTags('locations')
@ApiBearerAuth()
@Controller('locations')
export class LocationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Roles(Role.PERSONA, Role.EMPRESA)
  @Put('me')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Actualizar mi ubicación de referencia (persona) o de la sede (empresa)',
  })
  async update(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateLocationDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    if (!dto.consent)
      throw new BadRequestException(
        'Se requiere tu consentimiento para usar la ubicación',
      );
    const point = pointSql(dto);
    if (user.role === Role.PERSONA) {
      await this.prisma.$executeRaw`
        UPDATE person_profiles SET location = ${point}, location_consent = true, location_updated_at = now()
        WHERE user_id = ${user.id}::uuid`;
    } else {
      await this.prisma
        .$executeRaw`UPDATE companies SET location = ${point} WHERE user_id = ${user.id}::uuid`;
    }
    // No se registran las coordenadas en la auditoría (privacidad)
    await this.audit.log({
      userId: user.id,
      action: 'LOCATION_UPDATED',
      entity: user.role === Role.PERSONA ? 'PersonProfile' : 'Company',
      meta,
    });
  }
}
