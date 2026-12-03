import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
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
import { PersonsService } from './persons.service.js';
import { RegisterPersonDto, UpdatePersonDto } from './dto/person.dto.js';
import type { UploadedFileLike } from '../documents/documents.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@ApiTags('persons')
@Controller('persons')
export class PersonsController {
  constructor(
    private readonly persons: PersonsService,
    private readonly cookies: SessionCookies,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  @ApiOperation({ summary: 'Registro de persona (inicia sesión al terminar)' })
  async register(
    @Body() dto: RegisterPersonDto,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { tokens, user } = await this.persons.register(dto, meta);
    return { ...this.cookies.set(res, tokens), user };
  }

  @ApiBearerAuth()
  @Roles(Role.PERSONA)
  @Get('me')
  @ApiOperation({ summary: 'Mi perfil' })
  me(@CurrentUser() user: AuthUser) {
    return this.persons.me(user.id);
  }

  @ApiBearerAuth()
  @Roles(Role.PERSONA)
  @Patch('me')
  @ApiOperation({ summary: 'Actualizar mi perfil laboral y de contacto' })
  update(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdatePersonDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.persons.update(user.id, dto, meta);
  }

  @ApiBearerAuth()
  @Roles(Role.PERSONA)
  @Post('me/photo')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  @ApiOperation({ summary: 'Subir fotografía de perfil' })
  photo(@CurrentUser() user: AuthUser, @UploadedFile() file: UploadedFileLike) {
    return this.persons.uploadPhoto(user.id, file);
  }

  @ApiBearerAuth()
  @Roles(Role.PERSONA)
  @Get('me/photo-url')
  async myPhoto(@CurrentUser() user: AuthUser) {
    const p = await this.prisma.personProfile.findUniqueOrThrow({
      where: { userId: user.id },
      select: { id: true },
    });
    return this.persons.photoUrl(p.id);
  }

  @ApiBearerAuth()
  @Roles(Role.ADMINISTRADOR)
  @Get(':id/photo-url')
  @ApiOperation({ summary: 'Foto de una persona (administrador)' })
  photoUrl(@Param('id', ParseUUIDPipe) id: string) {
    return this.persons.photoUrl(id);
  }
}
