import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import request from 'supertest';
import { bearer, createTestApp, createUser, ensureBase } from './helpers.js';

describe('Diagnóstico de infraestructura (e2e)', () => {
  let app: INestApplication;
  let admin: Awaited<ReturnType<typeof createUser>>;

  beforeAll(async () => {
    app = await createTestApp();
    await ensureBase(app);
    admin = await createUser(app, Role.ADMINISTRADOR);
  });
  afterAll(async () => {
    await app.close();
  });

  it('solo el administrador puede verlo', async () => {
    const persona = await createUser(app, Role.PERSONA);
    await request(app.getHttpServer()).get('/api/admin/diagnostics').set(bearer(persona.token)).expect(403);
    await request(app.getHttpServer()).post('/api/admin/diagnostics/storage').set(bearer(persona.token)).expect(403);
  });

  it('lista la revisión de configuración sin exponer secretos', async () => {
    const res = await request(app.getHttpServer()).get('/api/admin/diagnostics').set(bearer(admin.token)).expect(200);
    const keys = res.body.checks.map((c: { key: string }) => c.key);
    expect(keys).toEqual(expect.arrayContaining(['WEB_URL', 'SMTP', 'STORAGE']));
    expect(JSON.stringify(res.body)).not.toContain(process.env.JWT_SECRET!);
  });

  it('prueba de almacenamiento: sube, descarga y borra', async () => {
    const res = await request(app.getHttpServer()).post('/api/admin/diagnostics/storage').set(bearer(admin.token)).expect(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.steps).toHaveLength(4);
  });

  it('correo de prueba sin SMTP explica la causa', async () => {
    const res = await request(app.getHttpServer()).post('/api/admin/diagnostics/email').set(bearer(admin.token)).expect(200);
    expect(res.body).toMatchObject({ ok: false, to: admin.user.email });
    expect(res.body.error).toContain('SMTP_HOST');
  });
});
