import type { ConfigService } from '@nestjs/config';
import { SessionCookies } from './session-cookies.js';

const cookies = (env: Record<string, string>) =>
  new SessionCookies({
    get: (k: string) => env[k],
  } as unknown as ConfigService);

describe('SessionCookies', () => {
  it('web y API en sitios distintos: cookie Secure, SameSite=None y Partitioned', () => {
    const o = cookies({
      NODE_ENV: 'production',
      COOKIE_SAMESITE: 'none',
    }).options();
    expect(o).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      path: '/api/auth',
    });
  });

  it('mismo sitio (lax): sin Partitioned', () => {
    const o = cookies({
      NODE_ENV: 'production',
      COOKIE_SAMESITE: 'lax',
    }).options();
    expect(o.sameSite).toBe('lax');
    expect(o.partitioned).toBeUndefined();
  });
});
