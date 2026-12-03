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
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { Public } from '../common/decorators/public.decorator.js';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator.js';
import {
  ReqMeta,
  type RequestMeta,
} from '../common/decorators/request-meta.decorator.js';
import { AuthService, type IssuedTokens } from './auth.service.js';
import { ChangePasswordDto, LoginDto } from './dto/auth.dto.js';

export const REFRESH_COOKIE = 'turno_rt';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  private cookieOptions(expires?: Date): CookieOptions {
    const sameSite =
      this.config.get<'lax' | 'strict' | 'none'>('COOKIE_SAMESITE') ?? 'lax';
    return {
      httpOnly: true,
      secure:
        this.config.get('NODE_ENV') === 'production' || sameSite === 'none',
      sameSite,
      path: '/api/auth',
      expires,
    };
  }

  /** El refresh token viaja solo en cookie httpOnly; el access token en el cuerpo. */
  setSession(res: Response, tokens: IssuedTokens) {
    res.cookie(
      REFRESH_COOKIE,
      tokens.refreshToken,
      this.cookieOptions(tokens.refreshExpiresAt),
    );
    return { accessToken: tokens.accessToken };
  }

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
    return { ...this.setSession(res, tokens), user };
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
      return { ...this.setSession(res, tokens), user };
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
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
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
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
