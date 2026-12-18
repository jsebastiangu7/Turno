import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { REFRESH_COOKIE, SessionCookies } from './session-cookies.js';
import { Public } from '../common/decorators/public.decorator.js';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator.js';
import {
  ReqMeta,
  type RequestMeta,
} from '../common/decorators/request-meta.decorator.js';
import { AuthService } from './auth.service.js';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  ResetPasswordDto,
} from './dto/auth.dto.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookies: SessionCookies,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Iniciar sesión' })
  async login(
    @Body() dto: LoginDto,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { tokens, user } = await this.auth.login(
      dto.email,
      dto.password,
      meta,
    );
    return { ...this.cookies.set(res, tokens), user };
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Renovar el access token con la cookie de refresh (rotación)',
  })
  async refresh(
    @Req() req: Request,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ) {
    try {
      const { tokens, user } = await this.auth.refresh(
        req.cookies?.[REFRESH_COOKIE],
        meta,
      );
      return { ...this.cookies.set(res, tokens), user };
    } catch (err) {
      this.cookies.clear(res);
      throw err;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cerrar sesión' })
  async logout(
    @Req() req: Request & { user?: AuthUser },
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE], req.user?.id, meta);
    this.cookies.clear(res);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot-password')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Enviar enlace de recuperación de contraseña (responde igual exista o no la cuenta)',
  })
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    await this.auth.requestPasswordReset(dto.email, meta);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('reset-password')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Restablecer la contraseña con el enlace del correo (cierra todas las sesiones)',
  })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    await this.auth.resetPassword(dto.token, dto.newPassword, meta);
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Usuario autenticado' })
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('change-password')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cambiar contraseña (cierra las demás sesiones)' })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    await this.auth.changePassword(
      user.id,
      dto.currentPassword,
      dto.newPassword,
      meta,
    );
  }
}
