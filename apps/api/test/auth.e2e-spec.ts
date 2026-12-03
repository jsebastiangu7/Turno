import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import request from 'supertest';
import { bearer, createTestApp, createUser, PASSWORD } from './helpers.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Autenticación y RBAC (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  const refreshCookie = (res: request.Response) =>
    ([] as string[])
      .concat(res.headers['set-cookie'] ?? [])
      .find((c) => c.startsWith('turno_rt='))!;

  it('inicia sesión, emite cookie httpOnly y registra auditoría', async () => {
    const { user } = await createUser(app, Role.PERSONA);
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    expect(res.body.accessToken).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({ email: user.email, role: 'PERSONA' });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(refreshCookie(res)).toMatch(/HttpOnly/i);

    const log = await app
      .get(PrismaService)
      .auditLog.findFirst({ where: { userId: user.id, action: 'AUTH_LOGIN' } });
    expect(log).not.toBeNull();
  });

  it('rechaza credenciales incorrectas con un mensaje genérico', async () => {
    const { user } = await createUser(app, Role.EMPRESA);
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: 'Otra12345' })
      .expect(401);
    expect(res.body.message).toBe('Correo o contraseña incorrectos');
  });

  it('exige token en rutas protegidas', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set(bearer('basura'))
      .expect(401);
  });

  it('rota el refresh token, tolera concurrencia breve y revoca la familia si se reutiliza uno viejo', async () => {
    const { user } = await createUser(app, Role.PERSONA);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD });
    const first = refreshCookie(login).split(';')[0];

    const r1 = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', first)
      .expect(200);
    const second = refreshCookie(r1).split(';')[0];
    expect(second).not.toBe(first);

    // Dentro de la ventana de gracia (pestañas concurrentes) el token rotado aún sirve
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', first)
      .expect(200);

    // Pasada la ventana, reutilizar el token rotado se trata como robo → se revoca toda la familia
    const prisma = app.get(PrismaService);
    await prisma.refreshToken.updateMany({
      where: { userId: user.id, replacedBy: { not: null } },
      data: { revokedAt: new Date(Date.now() - 60_000) },
    });
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', first)
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', second)
      .expect(401);
    expect(
      await prisma.auditLog.count({
        where: { userId: user.id, action: 'AUTH_REFRESH_REUSE_DETECTED' },
      }),
    ).toBe(1);
  });

  it('tras cerrar sesión, el refresh token deja de servir', async () => {
    const { user } = await createUser(app, Role.PERSONA);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD });
    const cookie = refreshCookie(login).split(';')[0];
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(204);
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', cookie)
      .expect(401);
  });

  it('una cuenta desactivada pierde acceso inmediatamente', async () => {
    const { user, token } = await createUser(app, Role.PERSONA);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set(bearer(token))
      .expect(200);
    await app
      .get(PrismaService)
      .user.update({ where: { id: user.id }, data: { isActive: false } });
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set(bearer(token))
      .expect(401);
  });

  it('RBAC: solo ADMINISTRADOR consulta la auditoría', async () => {
    const persona = await createUser(app, Role.PERSONA);
    const empresa = await createUser(app, Role.EMPRESA);
    const admin = await createUser(app, Role.ADMINISTRADOR);
    await request(app.getHttpServer())
      .get('/api/audit')
      .set(bearer(persona.token))
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/audit')
      .set(bearer(empresa.token))
      .expect(403);
    const res = await request(app.getHttpServer())
      .get('/api/audit')
      .set(bearer(admin.token))
      .expect(200);
    expect(res.body.items.length).toBeGreaterThan(0);
  });

  it('cambiar contraseña cierra las demás sesiones', async () => {
    const { user, token } = await createUser(app, Role.EMPRESA);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD });
    const cookie = refreshCookie(login).split(';')[0];
    await request(app.getHttpServer())
      .post('/api/auth/change-password')
      .set(bearer(token))
      .send({ currentPassword: PASSWORD, newPassword: 'Nueva12345' })
      .expect(204);
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', cookie)
      .expect(401);
  });
});
