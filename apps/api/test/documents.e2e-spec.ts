import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import request from 'supertest';
import {
  bearer,
  createTestApp,
  createUser,
  ensureBase,
  PNG,
  registerCompany,
  registerPerson,
  uploadDoc,
} from './helpers.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Documentos legales y validación (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await ensureBase(app);
    adminToken = (await createUser(app, Role.ADMINISTRADOR)).token;
  });
  afterAll(async () => {
    await app.close();
  });

  const types = (appliesTo: 'PERSONA' | 'EMPRESA') =>
    prisma.documentType.findMany({
      where: { appliesTo, isRequired: true },
      orderBy: { code: 'asc' },
    });
  const review = (
    id: string,
    decision: string,
    reason?: string,
    token = adminToken,
  ) =>
    request(app.getHttpServer())
      .post(`/api/documents/${id}/review`)
      .set(bearer(token))
      .send({ decision, reason });

  it('rechaza archivos cuyo contenido no es PDF/JPG/PNG aunque digan serlo', async () => {
    const { token } = await registerPerson(app);
    const [t] = await types('PERSONA');
    const res = await uploadDoc(
      app,
      token,
      t.id,
      Buffer.from('MZ ejecutable disfrazado'),
      'cedula.pdf',
    ).expect(400);
    expect(res.body.message).toMatch(/Formato no permitido/);
  });

  it('no permite cargar un tipo de documento de otro perfil', async () => {
    const { token } = await registerPerson(app);
    const [empresaType] = await types('EMPRESA');
    await uploadDoc(app, token, empresaType.id).expect(400);
  });

  it('flujo completo: carga → rechazo → reemplazo → aprobación → VALIDADO', async () => {
    const { token, user, person } = await registerPerson(app);
    const [t1, t2] = await types('PERSONA');

    const d1 = await uploadDoc(app, token, t1.id).expect(201);
    expect(d1.body).toMatchObject({
      status: 'PENDIENTE',
      version: 1,
      mimeType: 'application/pdf',
    });
    expect(d1.body.storageKey).toBeUndefined();
    expect(
      (
        await prisma.personProfile.findUniqueOrThrow({
          where: { id: person.id },
        })
      ).validationStatus,
    ).toBe('PENDIENTE_DOCUMENTACION');

    const d2 = await uploadDoc(app, token, t2.id, PNG, 'rut.png').expect(201);
    expect(
      (
        await prisma.personProfile.findUniqueOrThrow({
          where: { id: person.id },
        })
      ).validationStatus,
    ).toBe('EN_REVISION');

    // El rechazo exige motivo
    await review(d2.body.id, 'RECHAZADO').expect(400);
    const rej = await review(
      d2.body.id,
      'RECHAZADO',
      'Documento ilegible',
    ).expect(201);
    expect(rej.body.validationStatus).toBe('RECHAZADO');
    await review(d2.body.id, 'APROBADO').expect(409); // ya revisado

    // Reemplazo del rechazado → nueva versión
    const d2b = await uploadDoc(app, token, t2.id).expect(201);
    expect(d2b.body.version).toBe(2);
    const mine = await request(app.getHttpServer())
      .get('/api/documents/me')
      .set(bearer(token))
      .expect(200);
    const rutRow = mine.body.find(
      (r: { type: { id: string } }) => r.type.id === t2.id,
    );
    expect(rutRow.current.id).toBe(d2b.body.id);
    expect(rutRow.history[0].rejectionReason).toBe('Documento ilegible');

    await review(d1.body.id, 'APROBADO').expect(201);
    const ok = await review(d2b.body.id, 'APROBADO').expect(201);
    expect(ok.body.validationStatus).toBe('VALIDADO');

    // Un documento aprobado no se reemplaza desde la cuenta del usuario
    await uploadDoc(app, token, t1.id).expect(409);

    // Trazabilidad
    const reviews = await prisma.documentReview.count({
      where: { document: { ownerId: user.id } },
    });
    expect(reviews).toBe(3);
    const audit = await prisma.auditLog.count({
      where: {
        action: { in: ['DOCUMENT_APPROVED', 'DOCUMENT_REJECTED'] },
        metadata: { path: ['owner'], equals: user.id },
      },
    });
    expect(audit).toBe(3);
  });

  it('solo ADMINISTRADOR revisa documentos y ve la cola', async () => {
    const p = await registerPerson(app);
    const c = await registerCompany(app);
    const [t] = await types('PERSONA');
    const d = await uploadDoc(app, p.token, t.id).expect(201);
    await review(d.body.id, 'APROBADO', undefined, p.token).expect(403);
    await review(d.body.id, 'APROBADO', undefined, c.token).expect(403);
    await request(app.getHttpServer())
      .get('/api/documents/review-queue')
      .set(bearer(c.token))
      .expect(403);
    const q = await request(app.getHttpServer())
      .get('/api/documents/review-queue')
      .set(bearer(adminToken))
      .expect(200);
    expect(q.body.items.some((i: { id: string }) => i.id === d.body.id)).toBe(
      true,
    );
  });

  it('los archivos son privados: solo el dueño o un admin obtienen URL firmada temporal', async () => {
    const owner = await registerPerson(app);
    const other = await registerPerson(app);
    const [t] = await types('PERSONA');
    const d = await uploadDoc(app, owner.token, t.id).expect(201);
    await request(app.getHttpServer())
      .get(`/api/documents/${d.body.id}/url`)
      .set(bearer(other.token))
      .expect(404);
    const mine = await request(app.getHttpServer())
      .get(`/api/documents/${d.body.id}/url`)
      .set(bearer(owner.token))
      .expect(200);
    expect(mine.body.expiresInSeconds).toBe(300);
    await request(app.getHttpServer())
      .get(`/api/documents/${d.body.id}/url`)
      .set(bearer(adminToken))
      .expect(200);
  });

  it('una empresa suspendida no se revalida sola; al reactivarla se recalcula', async () => {
    const c = await registerCompany(app);
    for (const t of await types('EMPRESA')) {
      const d = await uploadDoc(app, c.token, t.id).expect(201);
      await review(d.body.id, 'APROBADO').expect(201);
    }
    expect(
      (await prisma.company.findUniqueOrThrow({ where: { id: c.company.id } }))
        .validationStatus,
    ).toBe('VALIDADO');
    await request(app.getHttpServer())
      .post(`/api/admin/companies/${c.company.id}/suspend`)
      .set(bearer(adminToken))
      .send({ reason: 'Verificación' })
      .expect(201);
    expect(
      (await prisma.company.findUniqueOrThrow({ where: { id: c.company.id } }))
        .validationStatus,
    ).toBe('SUSPENDIDO');
    const r = await request(app.getHttpServer())
      .post(`/api/admin/companies/${c.company.id}/reinstate`)
      .set(bearer(adminToken))
      .expect(201);
    expect(r.body.validationStatus).toBe('VALIDADO');
  });
});
