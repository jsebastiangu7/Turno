import { INestApplication } from '@nestjs/common';
import { vi } from 'vitest';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { bearer, createTestApp, ensureBase, registerCompany, registerPerson, validateAccount } from './helpers.js';

const MEDELLIN = { lat: 6.2442, lng: -75.5812 };
const inDays = (d: number, h = 0) => new Date(Date.now() + d * 86_400_000 + h * 3_600_000).toISOString();

describe('Contratación: aceptaciones, contraofertas y concurrencia (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let sectorId: string;
  let company: Awaited<ReturnType<typeof registerCompany>>;
  const http = () => request(app.getHttpServer());

  let day = 10;
  /** Cada turno en un día distinto para que no se crucen entre pruebas. */
  async function createShift(overrides: Record<string, unknown> = {}) {
    day += 1;
    const res = await http()
      .post('/api/shifts')
      .set(bearer(company.token))
      .send({
        sectorId,
        title: 'Logística de evento',
        description: 'Montaje y atención de stands en feria comercial.',
        startsAt: inDays(day),
        endsAt: inDays(day, 6),
        paymentType: 'FIJO',
        amount: 100000,
        requiredSlots: 1,
        location: { address: 'Plaza Mayor', city: 'Medellín', ...MEDELLIN },
        ...overrides,
      })
      .expect(201);
    return res.body as { id: string };
  }

  /** Persona validada rápida (para pruebas masivas se marca VALIDADO directamente). */
  async function quickPerson(overrides: Record<string, unknown> = {}) {
    const p = await registerPerson(app, { location: MEDELLIN, ...overrides });
    await prisma.personProfile.update({ where: { id: p.person.id }, data: { validationStatus: 'VALIDADO' } });
    return p;
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await ensureBase(app);
    sectorId = (await prisma.sector.findFirstOrThrow()).id;
    company = await registerCompany(app, { location: MEDELLIN, city: 'Medellín' });
    await validateAccount(app, company.token, company.user.id, 'EMPRESA');
  });
  afterAll(async () => {
    await app.close();
  });

  it('PRUEBA OBLIGATORIA: dos usuarios no pueden tomar el mismo último cupo al mismo tiempo', async () => {
    const shift = await createShift({ requiredSlots: 1 });
    const a = await registerPerson(app, { location: MEDELLIN, firstName: 'Ana' });
    const b = await registerPerson(app, { location: MEDELLIN, firstName: 'Beto' });
    await validateAccount(app, a.token, a.user.id, 'PERSONA');
    await validateAccount(app, b.token, b.user.id, 'PERSONA');

    const [r1, r2] = await Promise.all([
      http().post(`/api/shifts/${shift.id}/accept`).set(bearer(a.token)),
      http().post(`/api/shifts/${shift.id}/accept`).set(bearer(b.token)),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
    const loser = r1.status === 409 ? r1 : r2;
    expect(loser.body.message).toBe('El cupo acaba de ser ocupado por otra persona');

    const db = await prisma.shift.findUniqueOrThrow({ where: { id: shift.id } });
    expect(db.filledSlots).toBe(1);
    expect(db.status).toBe('CUPO_COMPLETO');
    expect(await prisma.shiftAssignment.count({ where: { shiftId: shift.id } })).toBe(1);
  });

  it('carrera masiva: 12 personas por 3 cupos → exactamente 3 confirmadas, nunca sobrecupo', async () => {
    const shift = await createShift({ requiredSlots: 3 });
    const people = await Promise.all(Array.from({ length: 12 }, () => quickPerson()));
    const results = await Promise.all(people.map((p) => http().post(`/api/shifts/${shift.id}/accept`).set(bearer(p.token))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 409)).toHaveLength(9);
    const db = await prisma.shift.findUniqueOrThrow({ where: { id: shift.id } });
    expect(db.filledSlots).toBe(3);
    expect(await prisma.shiftAssignment.count({ where: { shiftId: shift.id, status: 'CONFIRMADA' } })).toBe(3);
  });

  it('doble clic de la misma persona: una sola asignación', async () => {
    const shift = await createShift({ requiredSlots: 5 });
    const p = await quickPerson();
    const rs = await Promise.all([1, 2, 3].map(() => http().post(`/api/shifts/${shift.id}/accept`).set(bearer(p.token))));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
    expect((await prisma.shift.findUniqueOrThrow({ where: { id: shift.id } })).filledSlots).toBe(1);
  });

  it('aceptar revela la dirección; sin validar no se puede aceptar', async () => {
    const shift = await createShift({ requiredSlots: 2 });
    const unvalidated = await registerPerson(app, { location: MEDELLIN });
    await http().post(`/api/shifts/${shift.id}/accept`).set(bearer(unvalidated.token)).expect(403);

    const p = await quickPerson();
    const res = await http().post(`/api/shifts/${shift.id}/accept`).set(bearer(p.token)).expect(201);
    expect(res.body.shift).toMatchObject({ filledSlots: 1, requiredSlots: 2, status: 'ABIERTO', address: 'Plaza Mayor' });
    const detail = await http().get(`/api/shifts/${shift.id}`).set(bearer(p.token)).expect(200);
    expect(detail.body.address).toBe('Plaza Mayor');
    expect(detail.body.myAssignment.status).toBe('CONFIRMADA');

    const mine = await http().get('/api/assignments/me').set(bearer(p.token)).expect(200);
    expect(mine.body[0]).toMatchObject({ status: 'CONFIRMADA', agreedAmount: 100000 });
    expect(mine.body[0].contact.phone).toBeTruthy();

    // La empresa ve a la persona confirmada con su teléfono
    const forCompany = await http().get(`/api/shifts/${shift.id}`).set(bearer(company.token)).expect(200);
    expect(forCompany.body.assignments[0].person.phone).toBe('3001234567');
  });

  it('valida requisitos: las habilidades no bloquean (coincidencia parcial) y el cruce de horarios sí', async () => {
    const p = await quickPerson({ skills: ['Logística'] });
    const needsBartender = await createShift({ requiredSkills: ['Bartender', 'Logística'] });
    const detail = await http().get(`/api/shifts/${needsBartender.id}`).set(bearer(p.token)).expect(200);
    expect(detail.body.missingSkills).toEqual(['Bartender']);
    await http().post(`/api/shifts/${needsBartender.id}/accept`).set(bearer(p.token)).expect(201);
    const forCompany = await http().get(`/api/shifts/${needsBartender.id}`).set(bearer(company.token)).expect(200);
    expect(forCompany.body.assignments[0].person.skillMatch).toEqual({ pct: 50, matched: ['Logística'], missing: ['Bartender'] });

    const first = await createShift({ requiredSlots: 2 });
    const s = await prisma.shift.findUniqueOrThrow({ where: { id: first.id } });
    const overlapping = await createShift({ startsAt: new Date(s.startsAt.getTime() + 3_600_000).toISOString(), endsAt: new Date(s.endsAt.getTime() + 3_600_000).toISOString() });
    await http().post(`/api/shifts/${first.id}/accept`).set(bearer(p.token)).expect(201);
    const res = await http().post(`/api/shifts/${overlapping.id}/accept`).set(bearer(p.token)).expect(409);
    expect(res.body.message).toMatch(/Se cruza/);
  });

  it('cancelar mi participación libera el cupo y reabre el turno', async () => {
    const shift = await createShift({ requiredSlots: 2 });
    const p = await quickPerson();
    const acc = await http().post(`/api/shifts/${shift.id}/accept`).set(bearer(p.token)).expect(201);
    await http().post(`/api/assignments/${acc.body.assignmentId}/cancel`).set(bearer(p.token)).send({ reason: 'Calamidad' }).expect(200);
    const db = await prisma.shift.findUniqueOrThrow({ where: { id: shift.id } });
    expect(db.filledSlots).toBe(0);
    expect(db.status).toBe('PUBLICADO');
    await http().post(`/api/assignments/${acc.body.assignmentId}/cancel`).set(bearer(p.token)).expect(409);
    // Otra persona ya puede tomarlo
    const other = await quickPerson();
    await http().post(`/api/shifts/${shift.id}/accept`).set(bearer(other.token)).expect(201);
  });

  it('quien cancela espera el tiempo configurado (15 s por defecto) antes de volver a tomar el turno', async () => {
    const shift = await createShift({ requiredSlots: 2 });
    const p = await quickPerson();
    const acc = await http().post(`/api/shifts/${shift.id}/accept`).set(bearer(p.token)).expect(201);
    await http().post(`/api/assignments/${acc.body.assignmentId}/cancel`).set(bearer(p.token)).expect(200);
    const blocked = await http().post(`/api/shifts/${shift.id}/accept`).set(bearer(p.token)).expect(409);
    expect(blocked.body.message).toMatch(/Podrás volver a tomarlo en \d+ segundos/);

    // Pasada la espera (se simula retrocediendo la hora de cancelación) puede volver
    await prisma.shiftAssignment.update({ where: { id: acc.body.assignmentId }, data: { cancelledAt: new Date(Date.now() - 16_000) } });
    const again = await http().post(`/api/shifts/${shift.id}/accept`).set(bearer(p.token)).expect(201);
    expect(again.body.assignmentId).toBe(acc.body.assignmentId); // reactiva la misma fila, sin duplicados
    const db = await prisma.shift.findUniqueOrThrow({ where: { id: shift.id } });
    expect(db.filledSlots).toBe(1);
    expect(await prisma.shiftAssignment.count({ where: { shiftId: shift.id, personId: p.person.id } })).toBe(1);
  });

  describe('contraofertas', () => {
    it('solo en turnos negociables; una pendiente por persona; historial', async () => {
      const fixed = await createShift();
      const p = await quickPerson();
      await http().post(`/api/shifts/${fixed.id}/counter-offers`).set(bearer(p.token)).send({ proposedAmount: 150000 }).expect(400);

      const neg = await createShift({ paymentType: 'NEGOCIABLE', requiredSlots: 2 });
      const co = await http().post(`/api/shifts/${neg.id}/counter-offers`).set(bearer(p.token)).send({ proposedAmount: 130000, message: 'Tengo experiencia en ferias' }).expect(201);
      expect(co.body).toMatchObject({ status: 'PENDIENTE', proposedAmount: 130000, originalAmount: 100000 });
      await http().post(`/api/shifts/${neg.id}/counter-offers`).set(bearer(p.token)).send({ proposedAmount: 120000 }).expect(409);

      const detail = await http().get(`/api/shifts/${neg.id}`).set(bearer(company.token)).expect(200);
      expect(detail.body.counterOffers).toHaveLength(1);

      // Retirar y volver a proponer
      await http().post(`/api/counter-offers/${co.body.id}/withdraw`).set(bearer(p.token)).expect(200);
      const again = await http().post(`/api/shifts/${neg.id}/counter-offers`).set(bearer(p.token)).send({ proposedAmount: 120000 }).expect(201);

      // La empresa la acepta: se crea la asignación con el valor pactado
      const acc = await http().post(`/api/counter-offers/${again.body.id}/accept`).set(bearer(company.token)).expect(200);
      expect(acc.body).toMatchObject({ status: 'ACEPTADA', filledSlots: 1 });
      const a = await prisma.shiftAssignment.findUniqueOrThrow({ where: { id: acc.body.assignmentId } });
      expect(Number(a.agreedAmount)).toBe(120000);
      // No se puede aceptar dos veces
      await http().post(`/api/counter-offers/${again.body.id}/accept`).set(bearer(company.token)).expect(409);

      const hist = await http().get(`/api/counter-offers/${again.body.id}/history`).set(bearer(p.token)).expect(200);
      expect(hist.body.map((h: { status: string }) => h.status)).toEqual(['PENDIENTE', 'ACEPTADA']);
      // Otra persona no ve el historial ajeno
      const stranger = await quickPerson();
      await http().get(`/api/counter-offers/${again.body.id}/history`).set(bearer(stranger.token)).expect(404);
    });

    it('rechazo notifica a la persona y le permite aceptar el valor publicado', async () => {
      const neg = await createShift({ paymentType: 'NEGOCIABLE', requiredSlots: 2 });
      const p = await quickPerson();
      const co = await http().post(`/api/shifts/${neg.id}/counter-offers`).set(bearer(p.token)).send({ proposedAmount: 200000 }).expect(201);
      await http().post(`/api/counter-offers/${co.body.id}/reject`).set(bearer(company.token)).send({ reason: 'Fuera de presupuesto' }).expect(200);
      // Las notificaciones se envían en segundo plano
      await vi.waitFor(async () => expect(await prisma.notification.count({ where: { userId: p.user.id, type: 'CONTRAOFERTA_RECHAZADA' } })).toBe(1));
      await http().post(`/api/shifts/${neg.id}/accept`).set(bearer(p.token)).expect(201);
    });

    it('al llenarse el turno, las contraofertas pendientes quedan SIN_CUPO', async () => {
      const neg = await createShift({ paymentType: 'NEGOCIABLE', requiredSlots: 1 });
      const offerer = await quickPerson();
      const co = await http().post(`/api/shifts/${neg.id}/counter-offers`).set(bearer(offerer.token)).send({ proposedAmount: 110000 }).expect(201);
      const taker = await quickPerson();
      await http().post(`/api/shifts/${neg.id}/accept`).set(bearer(taker.token)).expect(201);
      const o = await prisma.counterOffer.findUniqueOrThrow({ where: { id: co.body.id } });
      expect(o.status).toBe('SIN_CUPO');
      await http().post(`/api/counter-offers/${co.body.id}/accept`).set(bearer(company.token)).expect(409);
    });

    it('empresa aceptando contraoferta vs persona aceptando directo por el último cupo: solo uno gana', async () => {
      const neg = await createShift({ paymentType: 'NEGOCIABLE', requiredSlots: 1 });
      const offerer = await quickPerson();
      const co = await http().post(`/api/shifts/${neg.id}/counter-offers`).set(bearer(offerer.token)).send({ proposedAmount: 110000 }).expect(201);
      const direct = await quickPerson();
      const [r1, r2] = await Promise.all([
        http().post(`/api/counter-offers/${co.body.id}/accept`).set(bearer(company.token)),
        http().post(`/api/shifts/${neg.id}/accept`).set(bearer(direct.token)),
      ]);
      expect([r1.status, r2.status].filter((s) => s === 200 || s === 201)).toHaveLength(1);
      expect([r1.status, r2.status]).toContain(409);
      const db = await prisma.shift.findUniqueOrThrow({ where: { id: neg.id } });
      expect(db.filledSlots).toBe(1);
      expect(await prisma.shiftAssignment.count({ where: { shiftId: neg.id } })).toBe(1);
    });

    it('RBAC: una persona no decide contraofertas y una empresa no acepta turnos', async () => {
      const neg = await createShift({ paymentType: 'NEGOCIABLE', requiredSlots: 2 });
      const p = await quickPerson();
      const co = await http().post(`/api/shifts/${neg.id}/counter-offers`).set(bearer(p.token)).send({ proposedAmount: 90000 }).expect(201);
      await http().post(`/api/counter-offers/${co.body.id}/accept`).set(bearer(p.token)).expect(403);
      await http().post(`/api/shifts/${neg.id}/accept`).set(bearer(company.token)).expect(403);
      // Otra empresa no ve ni decide contraofertas ajenas
      const other = await registerCompany(app, { location: MEDELLIN });
      await http().post(`/api/counter-offers/${co.body.id}/accept`).set(bearer(other.token)).expect(404);
    });
  });
});
