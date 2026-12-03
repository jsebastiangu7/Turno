import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/setup-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { PasswordService } from '../src/auth/password.service.js';

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: ['error'] });
  setupApp(app);
  await app.init();
  return app;
}

export const PASSWORD = 'Prueba12345';
let seq = 0;

/** Crea un usuario directamente en la base de datos y devuelve su access token. */
export async function createUser(
  app: INestApplication,
  role: Role,
  email?: string,
) {
  const prisma = app.get(PrismaService);
  const passwords = app.get(PasswordService);
  const user = await prisma.user.create({
    data: {
      email: email ?? `u${Date.now()}-${++seq}@test.local`,
      role,
      passwordHash: await passwords.hash(PASSWORD),
    },
  });
  const token = await login(app, user.email);
  return { user, token };
}

export async function login(
  app: INestApplication,
  email: string,
  password = PASSWORD,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ email, password })
    .expect(200);
  return res.body.accessToken as string;
}

export function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

// ───── Fixtures de dominio ─────
import { DocumentStatus } from '@prisma/client';
import { seedBase } from '../src/seed/base.js';

export const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF',
);
export const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);

export async function ensureBase(app: INestApplication) {
  await seedBase(app.get(PrismaService) as never);
}

let docSeq = 1000;
export function uniqueDoc() {
  return String(Date.now()).slice(-7) + String(++docSeq);
}

/** NIT de prueba con su dígito de verificación válido. */
export function uniqueNit(): { nit: string; dv: string } {
  const PR = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  const nit = '9' + String(Date.now()).slice(-7) + String(++docSeq % 10);
  let sum = 0;
  for (let i = 0; i < nit.length; i++)
    sum += Number(nit[nit.length - 1 - i]) * PR[i];
  const r = sum % 11;
  return { nit, dv: String(r > 1 ? 11 - r : r) };
}

export const BOGOTA = { lat: 4.6533, lng: -74.0836 };

export function personPayload(overrides: Record<string, unknown> = {}) {
  return {
    email: `persona${uniqueDoc()}@test.local`,
    password: PASSWORD,
    firstName: 'Laura',
    lastName: 'Gómez',
    documentType: 'CC',
    documentNumber: uniqueDoc(),
    birthDate: '1996-05-20',
    phone: '3001234567',
    city: 'Bogotá',
    address: 'Cra 7 # 45-10',
    occupation: 'Mesera',
    skills: ['Servicio a la mesa', 'Bartender'],
    availability: { days: [5, 6, 7], slots: ['TARDE', 'NOCHE'] },
    location: BOGOTA,
    locationConsent: true,
    acceptTerms: true,
    ...overrides,
  };
}

export async function companyPayload(
  app: INestApplication,
  overrides: Record<string, unknown> = {},
) {
  const sector = await app.get(PrismaService).sector.findFirstOrThrow();
  const { nit, dv } = uniqueNit();
  return {
    email: `empresa${uniqueDoc()}@test.local`,
    password: PASSWORD,
    legalName: 'Agencia Eventos SAS',
    tradeName: 'Agencia Eventos',
    nit,
    verificationDigit: dv,
    companyType: 'SAS',
    economicActivity: '7310 Publicidad',
    sectorId: sector.id,
    address: 'Calle 93 # 11-20',
    city: 'Bogotá',
    phone: '6011234567',
    corporateEmail: 'contacto@agencia.test',
    legalRepresentative: {
      fullName: 'Carlos Pérez',
      documentType: 'CC',
      documentNumber: uniqueDoc(),
    },
    contactName: 'Ana Ruiz',
    contactPhone: '3109876543',
    location: { lat: 4.6767, lng: -74.0483 },
    acceptTerms: true,
    ...overrides,
  };
}

export async function registerPerson(
  app: INestApplication,
  overrides: Record<string, unknown> = {},
) {
  const body = personPayload(overrides);
  const res = await request(app.getHttpServer())
    .post('/api/persons/register')
    .send(body)
    .expect(201);
  const user = await app
    .get(PrismaService)
    .user.findUniqueOrThrow({
      where: { email: body.email },
      include: { person: true },
    });
  return {
    token: res.body.accessToken as string,
    user,
    person: user.person!,
    email: body.email,
  };
}

export async function registerCompany(
  app: INestApplication,
  overrides: Record<string, unknown> = {},
) {
  const body = await companyPayload(app, overrides);
  const res = await request(app.getHttpServer())
    .post('/api/companies/register')
    .send(body)
    .expect(201);
  const user = await app
    .get(PrismaService)
    .user.findUniqueOrThrow({
      where: { email: body.email },
      include: { company: true },
    });
  return {
    token: res.body.accessToken as string,
    user,
    company: user.company!,
    email: body.email,
  };
}

export function uploadDoc(
  app: INestApplication,
  token: string,
  documentTypeId: string,
  file = PDF,
  name = 'doc.pdf',
) {
  return request(app.getHttpServer())
    .post('/api/documents')
    .set(bearer(token))
    .field('documentTypeId', documentTypeId)
    .attach('file', file, name);
}

/** Carga y aprueba todos los documentos obligatorios → perfil VALIDADO. */
export async function validateAccount(
  app: INestApplication,
  token: string,
  userId: string,
  appliesTo: 'PERSONA' | 'EMPRESA',
) {
  const prisma = app.get(PrismaService);
  const types = await prisma.documentType.findMany({
    where: { appliesTo, isRequired: true, isActive: true },
  });
  for (const t of types) await uploadDoc(app, token, t.id).expect(201);
  const admin = await createUser(app, Role.ADMINISTRADOR);
  const docs = await prisma.document.findMany({
    where: {
      ownerId: userId,
      isCurrent: true,
      status: DocumentStatus.PENDIENTE,
    },
  });
  for (const d of docs) {
    await request(app.getHttpServer())
      .post(`/api/documents/${d.id}/review`)
      .set(bearer(admin.token))
      .send({ decision: 'APROBADO' })
      .expect(201);
  }
}
