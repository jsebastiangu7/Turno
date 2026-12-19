import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import request from 'supertest';
import { createTestApp, createUser, PASSWORD } from './helpers.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  NotificationsService,
  type EmailMessage,
} from '../src/notifications/notifications.service.js';

describe('Recuperación de contraseña (e2e)', () => {
  let app: INestApplication;
  let sent: EmailMessage[];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    sent = [];
    vi.spyOn(app.get(NotificationsService), 'sendEmail').mockImplementation(
      async (m) => {
        sent.push(m);
      },
    );
  });
  afterEach(() => vi.restoreAllMocks());

  const flush = () => new Promise((r) => setTimeout(r, 20));
  const tokenFrom = (m: EmailMessage) =>
    /restablecer-contrasena\?token=([\w-]+)/.exec(m.text)![1];

  it('envía el enlace, cambia la contraseña, cierra sesiones y el enlace no se reutiliza', async () => {
    const { user } = await createUser(app, Role.PERSONA);
    const login = await http()
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const cookie = ([] as string[])
      .concat(login.headers['set-cookie'] ?? [])
      .find((c) => c.startsWith('turno_rt='))!
      .split(';')[0];

    await http()
      .post('/api/auth/forgot-password')
      .send({ email: `  ${user.email.toUpperCase()} ` })
      .expect(204);
    await flush();
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(user.email);
    const token = tokenFrom(sent[0]);

    await http()
      .post('/api/auth/reset-password')
      .send({ token, newPassword: 'debil' })
      .expect(400);
    await http()
      .post('/api/auth/reset-password')
      .send({ token, newPassword: 'Nueva12345' })
      .expect(204);
    await flush();
    expect(sent[1].subject).toMatch(/contraseña cambió/);

    await http().post('/api/auth/refresh').set('Cookie', cookie).expect(401);
    await http()
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(401);
    await http()
      .post('/api/auth/login')
      .send({ email: user.email, password: 'Nueva12345' })
      .expect(200);

    const again = await http()
      .post('/api/auth/reset-password')
      .send({ token, newPassword: 'Otra123456' })
      .expect(400);
    expect(again.body.message).toMatch(/no es válido o ya venció/);
  });

  it('responde igual para correos inexistentes y no envía nada', async () => {
    await http()
      .post('/api/auth/forgot-password')
      .send({ email: 'nadie-existe@turnea.test' })
      .expect(204);
    await flush();
    expect(sent).toHaveLength(0);
  });

  it('solo el último enlace sirve y los vencidos se rechazan', async () => {
    const { user } = await createUser(app, Role.EMPRESA);
    await http().post('/api/auth/forgot-password').send({ email: user.email });
    await http().post('/api/auth/forgot-password').send({ email: user.email });
    await flush();
    const [first, second] = sent.map(tokenFrom);
    await http()
      .post('/api/auth/reset-password')
      .send({ token: first, newPassword: 'Nueva12345' })
      .expect(400);

    await app.get(PrismaService).passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await http()
      .post('/api/auth/reset-password')
      .send({ token: second, newPassword: 'Nueva12345' })
      .expect(400);
  });

  it('limita los correos por cuenta para evitar spam', async () => {
    const { user } = await createUser(app, Role.PERSONA);
    for (let i = 0; i < 5; i++) {
      await http()
        .post('/api/auth/forgot-password')
        .send({ email: user.email })
        .expect(204);
    }
    await flush();
    expect(sent).toHaveLength(3);
  });
});
