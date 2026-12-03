import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import request from 'supertest';
import {
  bearer,
  createTestApp,
  createUser,
  ensureBase,
  PASSWORD,
  registerCompany,
  registerPerson,
} from './helpers.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Panel administrativo y moderación (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Awaited<ReturnType<typeof createUser>>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await ensureBase(app);
    admin = await createUser(app, Role.ADMINISTRADOR);
  });
  afterAll(async () => {
    await app.close();
  });

  /** Crea un comentario pendiente de moderación sobre una asignación real. */
  async function pendingComment(score = 4.5) {
    const c = await registerCompany(app);
    const p = await registerPerson(app);
    const sector = await prisma.sector.findFirstOrThrow();
    const [shift] = await prisma.$queryRaw<{ id: string }[]>`
      INSERT INTO shifts (id, company_id, sector_id, title, description, starts_at, ends_at, payment_type, amount,
                          required_slots, filled_slots, status, address, city, location, updated_at)
      VALUES (gen_random_uuid(), ${c.company.id}::uuid, ${sector.id}::uuid, 'Turno pasado', 'x',
              now() - interval '2 day', now() - interval '2 day' + interval '6 hour', 'FIJO', 100000,
              1, 1, 'FINALIZADO', 'Calle 1', 'Bogotá', ST_SetSRID(ST_MakePoint(-74.08, 4.65), 4326)::geography, now())
      RETURNING id`;
    const assignment = await prisma.shiftAssignment.create({
      data: {
        shiftId: shift.id,
        personId: p.person.id,
        agreedAmount: 100000,
        status: 'FINALIZADA',
      },
    });
    const rating = await prisma.rating.create({
      data: {
        assignmentId: assignment.id,
        direction: 'EMPRESA_A_PERSONA',
        raterUserId: c.user.id,
        rateeUserId: p.user.id,
        score,
        comment: { create: { body: 'Excelente actitud' } },
      },
      include: { comment: true },
    });
    return { rating, comment: rating.comment!, persona: p, empresa: c };
  }

  describe('PRUEBA OBLIGATORIA: un usuario no administrador no puede acceder a moderación', () => {
    it('PERSONA y EMPRESA reciben 403 en todos los endpoints de moderación; sin sesión, 401', async () => {
      const { comment, persona, empresa } = await pendingComment();
      const server = app.getHttpServer();

      for (const token of [persona.token, empresa.token]) {
        await request(server)
          .get('/api/moderation/comments')
          .set(bearer(token))
          .expect(403);
        await request(server)
          .post(`/api/moderation/comments/${comment.id}/approve`)
          .set(bearer(token))
          .send({})
          .expect(403);
        await request(server)
          .post(`/api/moderation/comments/${comment.id}/reject`)
          .set(bearer(token))
          .send({})
          .expect(403);
      }
      await request(server).get('/api/moderation/comments').expect(401);
      await request(server)
        .post(`/api/moderation/comments/${comment.id}/approve`)
        .send({})
        .expect(401);

      // El comentario sigue intacto
      const after = await prisma.ratingComment.findUniqueOrThrow({
        where: { id: comment.id },
      });
      expect(after.status).toBe('PENDIENTE_MODERACION');
      expect(
        await prisma.commentModeration.count({
          where: { commentId: comment.id },
        }),
      ).toBe(0);
    });
  });

  it('el administrador modera; rechazar el comentario NO modifica el puntaje', async () => {
    const { rating, comment } = await pendingComment(3.5);
    const q = await request(app.getHttpServer())
      .get('/api/moderation/comments')
      .set(bearer(admin.token))
      .expect(200);
    expect(q.body.items.some((i: { id: string }) => i.id === comment.id)).toBe(
      true,
    );

    await request(app.getHttpServer())
      .post(`/api/moderation/comments/${comment.id}/reject`)
      .set(bearer(admin.token))
      .send({ reason: 'Datos personales' })
      .expect(201);
    const r = await prisma.rating.findUniqueOrThrow({
      where: { id: rating.id },
      include: { comment: true },
    });
    expect(Number(r.score)).toBe(3.5);
    expect(r.comment!.status).toBe('RECHAZADO');
    await request(app.getHttpServer())
      .post(`/api/moderation/comments/${comment.id}/approve`)
      .set(bearer(admin.token))
      .send({})
      .expect(409);
  });

  it('el panel admin está bloqueado para no administradores', async () => {
    const p = await registerPerson(app);
    for (const path of [
      '/api/admin/stats',
      '/api/admin/companies',
      '/api/admin/persons',
      '/api/admin/users',
      '/api/admin/config',
      '/api/admin/catalog',
    ]) {
      await request(app.getHttpServer())
        .get(path)
        .set(bearer(p.token))
        .expect(403);
    }
  });

  it('lista, busca y filtra empresas y personas', async () => {
    const c = await registerCompany(app, { tradeName: 'Eventos Zeta Únicos' });
    const res = await request(app.getHttpServer())
      .get('/api/admin/companies')
      .query({ q: 'zeta únicos' })
      .set(bearer(admin.token))
      .expect(200);
    expect(res.body.items.map((i: { id: string }) => i.id)).toContain(
      c.company.id,
    );
    const byNit = await request(app.getHttpServer())
      .get('/api/admin/companies')
      .query({ q: c.company.nit })
      .set(bearer(admin.token))
      .expect(200);
    expect(byNit.body.total).toBe(1);
    const detail = await request(app.getHttpServer())
      .get(`/api/admin/companies/${c.company.id}`)
      .set(bearer(admin.token))
      .expect(200);
    expect(
      detail.body.history.some(
        (h: { action: string }) => h.action === 'REGISTER_COMPANY',
      ),
    ).toBe(true);

    const p = await registerPerson(app, { firstName: 'Xiomara' });
    const persons = await request(app.getHttpServer())
      .get('/api/admin/persons')
      .query({ q: 'xiomara', validationStatus: 'PENDIENTE_DOCUMENTACION' })
      .set(bearer(admin.token))
      .expect(200);
    expect(persons.body.items.map((i: { id: string }) => i.id)).toContain(
      p.person.id,
    );
  });

  it('desactivar una cuenta bloquea el login y revoca sesiones', async () => {
    const p = await registerPerson(app);
    await request(app.getHttpServer())
      .patch(`/api/admin/users/${p.user.id}/active`)
      .set(bearer(admin.token))
      .send({ isActive: false })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: p.email, password: PASSWORD })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/persons/me')
      .set(bearer(p.token))
      .expect(401);
  });

  it('configura radios del motor de proximidad y valida el formato', async () => {
    await request(app.getHttpServer())
      .put('/api/admin/config/matching.radiiKm')
      .set(bearer(admin.token))
      .send({ value: [5, 2] })
      .expect(400);
    const ok = await request(app.getHttpServer())
      .put('/api/admin/config/matching.radiiKm')
      .set(bearer(admin.token))
      .send({ value: [1, 2, 4, 8] })
      .expect(200);
    expect(ok.body).toEqual([1, 2, 4, 8]);
    await request(app.getHttpServer())
      .put('/api/admin/config/matching.radiiKm')
      .set(bearer(admin.token))
      .send({ value: [1, 3, 5, 10, 20] })
      .expect(200);
  });

  it('gestiona sectores desde administración', async () => {
    const s = await request(app.getHttpServer())
      .post('/api/admin/sectors')
      .set(bearer(admin.token))
      .send({ name: `Sector ${Date.now()}` })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/api/admin/sectors/${s.body.id}`)
      .set(bearer(admin.token))
      .send({ isActive: false })
      .expect(200);
    const pub = await request(app.getHttpServer())
      .get('/api/sectors')
      .expect(200);
    expect(pub.body.map((x: { id: string }) => x.id)).not.toContain(s.body.id);
  });
});
