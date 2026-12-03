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
