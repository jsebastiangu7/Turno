import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import type { IssuedTokens } from './auth.service.js';

export const REFRESH_COOKIE = 'turno_rt';

/** Cookie httpOnly del refresh token, compartida por login y registro. */
@Injectable()
export class SessionCookies {
  constructor(private readonly config: ConfigService) {}

  options(expires?: Date): CookieOptions {
    const sameSite =
      this.config.get<'lax' | 'strict' | 'none'>('COOKIE_SAMESITE') ?? 'lax';
    const crossSite = sameSite === 'none';
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production' || crossSite,
      sameSite,
      // Con web y API en sitios distintos (p. ej. dos *.onrender.com) la cookie es de terceros
      // y Chrome, Safari y Brave la bloquean: la sesión se perdía al recargar. "Partitioned"
      // (CHIPS) la guarda ligada al sitio de la web, que es lo único que necesitamos.
      ...(crossSite ? { partitioned: true } : {}),
      path: '/api/auth',
      expires,
    };
  }

  /** Guarda el refresh token en cookie y devuelve solo el access token para el cuerpo. */
  set(res: Response, tokens: IssuedTokens) {
    res.cookie(
      REFRESH_COOKIE,
      tokens.refreshToken,
      this.options(tokens.refreshExpiresAt),
    );
    return { accessToken: tokens.accessToken };
  }

  clear(res: Response) {
    res.clearCookie(REFRESH_COOKIE, this.options());
  }
}
