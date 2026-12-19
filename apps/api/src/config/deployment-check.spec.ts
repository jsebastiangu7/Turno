import { checkDeployment, siteOf } from './deployment-check.js';

const base = {
  NODE_ENV: 'production',
  WEB_URL: 'https://app.turnea.co',
  CORS_ORIGINS: 'https://app.turnea.co',
  COOKIE_SAMESITE: 'lax',
  SMTP_HOST: 'smtp.resend.com',
  SMTP_PORT: '587',
  SMTP_USER: 'resend',
  SMTP_PASSWORD: 're_x',
  SMTP_FROM: 'Turnea <no-responder@turnea.co>',
  STORAGE_ENDPOINT: 'https://abc.r2.cloudflarestorage.com',
  STORAGE_ACCESS_KEY: 'k',
  STORAGE_SECRET_KEY: 's',
};
const level = (checks: ReturnType<typeof checkDeployment>, key: string) =>
  checks.find((c) => c.key === key)?.level;

describe('checkDeployment', () => {
  it('subdominios app./api. del mismo dominio con lax: todo en orden', () => {
    const checks = checkDeployment(base, 'https://api.turnea.co');
    expect(checks.every((c) => c.level === 'ok')).toBe(true);
  });

  it('lax con web y API en dos *.onrender.com rompe la sesión', () => {
    const env = { ...base, WEB_URL: 'https://turnosite.onrender.com', CORS_ORIGINS: 'https://turnosite.onrender.com' };
    expect(level(checkDeployment(env, 'https://turno-2bgw.onrender.com'), 'COOKIE_SAMESITE')).toBe('error');
    expect(level(checkDeployment({ ...env, COOKIE_SAMESITE: 'none' }, 'https://turno-2bgw.onrender.com'), 'COOKIE_SAMESITE')).toBe('ok');
  });

  it('sugiere lax cuando ya comparten dominio pero sigue en none', () => {
    expect(level(checkDeployment({ ...base, COOKIE_SAMESITE: 'none' }, 'https://api.turnea.co'), 'COOKIE_SAMESITE')).toBe('warn');
  });

  it('detecta la web fuera de CORS_ORIGINS y WEB_URL ausente o con ruta', () => {
    expect(level(checkDeployment({ ...base, CORS_ORIGINS: 'https://turnosite.onrender.com' }), 'CORS_ORIGINS')).toBe('error');
    expect(level(checkDeployment({ ...base, WEB_URL: undefined }), 'WEB_URL')).toBe('error');
    expect(level(checkDeployment({ ...base, WEB_URL: 'https://app.turnea.co/login' }), 'WEB_URL')).toBe('warn');
    expect(level(checkDeployment({ ...base, WEB_URL: 'http://app.turnea.co', CORS_ORIGINS: 'http://app.turnea.co' }), 'WEB_URL')).toBe('error');
  });

  it('correo: sin host, credenciales incompletas o puerto 25', () => {
    expect(level(checkDeployment({ ...base, SMTP_HOST: undefined }), 'SMTP')).toBe('error');
    expect(level(checkDeployment({ ...base, SMTP_PASSWORD: undefined }), 'SMTP')).toBe('error');
    expect(level(checkDeployment({ ...base, SMTP_PORT: '25' }), 'SMTP')).toBe('error');
  });

  it('almacenamiento incompleto', () => {
    expect(level(checkDeployment({ ...base, STORAGE_SECRET_KEY: undefined }), 'STORAGE')).toBe('error');
  });

  it('siteOf respeta .com.co y onrender.com', () => {
    expect(siteOf('app.turnea.com.co')).toBe('turnea.com.co');
    expect(siteOf('api.turnea.co')).toBe('turnea.co');
    expect(siteOf('turno-2bgw.onrender.com')).toBe('turno-2bgw.onrender.com');
  });
});
