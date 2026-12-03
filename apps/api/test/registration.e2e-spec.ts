import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  bearer,
  companyPayload,
  createTestApp,
  ensureBase,
  personPayload,
  registerCompany,
  registerPerson,
} from './helpers.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Registro de personas y empresas (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await ensureBase(app);
  });
  afterAll(async () => {
    await app.close();
  });

  it('registra una persona, inicia sesión y queda PENDIENTE_DOCUMENTACION', async () => {
    const { token, person } = await registerPerson(app);
    expect(person.validationStatus).toBe('PENDIENTE_DOCUMENTACION');
    const me = await request(app.getHttpServer())
      .get('/api/persons/me')
      .set(bearer(token))
      .expect(200);
    expect(me.body.firstName).toBe('Laura');
    expect(me.body.skills).toEqual(['servicio a la mesa', 'bartender']);
    // Privacidad: nunca se devuelven coordenadas
    expect(JSON.stringify(me.body)).not.toMatch(
      /-74\.08|4\.653|"lat"|"lng"|location"/,
    );
    const [row] = await prisma.$queryRaw<
      { lat: number }[]
    >`SELECT ST_Y(location::geometry) AS lat FROM person_profiles WHERE id = ${person.id}::uuid`;
    expect(row.lat).toBeCloseTo(4.6533, 4);
  });

  it('rechaza menores de edad, correos repetidos y registros sin consentimiento', async () => {
    const minor = new Date();
    minor.setFullYear(minor.getFullYear() - 17);
    await request(app.getHttpServer())
      .post('/api/persons/register')
      .send(personPayload({ birthDate: minor.toISOString().slice(0, 10) }))
      .expect(400);

    const first = personPayload();
    await request(app.getHttpServer())
      .post('/api/persons/register')
      .send(first)
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/persons/register')
      .send({ ...personPayload(), email: first.email })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/persons/register')
      .send(personPayload({ locationConsent: false }))
      .expect(400);
  });

  it('valida entradas y descarta campos no permitidos (ej. intentar registrarse como admin)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/persons/register')
      .send({ ...personPayload(), role: 'ADMINISTRADOR' })
      .expect(400);
    expect(String(res.body.message)).toMatch(/role/);
  });

  it('registra una empresa validando el dígito de verificación del NIT', async () => {
    const bad = await companyPayload(app);
    bad.verificationDigit = String((Number(bad.verificationDigit) + 1) % 10);
    const res = await request(app.getHttpServer())
      .post('/api/companies/register')
      .send(bad)
      .expect(400);
    expect(res.body.message).toMatch(/dígito de verificación/);

    const { token, company } = await registerCompany(app);
    expect(company.validationStatus).toBe('PENDIENTE_DOCUMENTACION');
    const me = await request(app.getHttpServer())
      .get('/api/companies/me')
      .set(bearer(token))
      .expect(200);
    expect(me.body.legalRepresentative.fullName).toBe('Carlos Pérez');
    expect(me.body.hasLocation).toBe(true);
  });

  it('no permite dos empresas con el mismo NIT', async () => {
    const { company } = await registerCompany(app);
    const dup = await companyPayload(app, {
      nit: company.nit,
      verificationDigit: company.verificationDigit,
    });
    await request(app.getHttpServer())
      .post('/api/companies/register')
      .send(dup)
      .expect(409);
  });

  it('una persona no puede usar endpoints de empresa y viceversa', async () => {
    const p = await registerPerson(app);
    const c = await registerCompany(app);
    await request(app.getHttpServer())
      .get('/api/companies/me')
      .set(bearer(p.token))
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/persons/me')
      .set(bearer(c.token))
      .expect(403);
  });
});
