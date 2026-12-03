import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { IsDefined } from 'class-validator';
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
import { SystemConfigService } from './system-config.service.js';

class SetConfigDto {
  @ApiProperty({
    description:
      'Nuevo valor (número, lista o mapa de pesos según el parámetro)',
  })
  @IsDefined()
  value: unknown;
}

@ApiTags('admin')
@ApiBearerAuth()
@Roles(Role.ADMINISTRADOR)
@Controller('admin/config')
export class SystemConfigController {
  constructor(private readonly config: SystemConfigService) {}

  @Get()
  @ApiOperation({ summary: 'Parámetros del sistema' })
  list() {
    return this.config.list();
  }

  @Put(':key')
  @ApiOperation({
    summary: 'Actualizar un parámetro (radios, pesos del ranking…)',
  })
  set(
    @Param('key') key: string,
    @Body() dto: SetConfigDto,
    @CurrentUser() user: AuthUser,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.config.set(key, dto.value, user.id, meta);
  }
}
