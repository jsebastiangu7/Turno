import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ShiftRemindersService } from '../src/hiring/shift-reminders.service.js';
import { bearer, createTestApp, ensureBase, registerCompany, registerPerson, validateAccount } from './helpers.js';

// Ciudad propia para no interferir con los candidatos de otras pruebas
const PASTO = { lat: 1.2136, lng: -77.2811 };
const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

describe('Operación del turno: aviso previo, llegada, salida, dotación y alimentación (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let sectorId: string;
  let company: Awaited<ReturnType<typeof registerCompany>>;
  const http = () => request(app.getHttpServer());

  let offsetDays = 0;
  async function createShift(overrides: Record<string, unknown> = {}, startInMinutes?: number) {
    // Por defecto cada turno en un día distinto (sin cruces); con startInMinutes, hoy
    const start = startInMinutes ?? (offsetDays += 1) * 1440 + 40_000;
    const res = await http()
      .post('/api/shifts')
      .set(bearer(company.token))
      .send({
        sectorId,
        title: 'Impulso de marca',
        description: 'Activación de marca en centro comercial.',
        startsAt: inMinutes(start),
        endsAt: inMinutes(start + 240),
        paymentType: 'FIJO',
        amount: 90000,
        requiredSlots: 2,
        location: { address: 'CC Unicentro', city: 'Pasto', ...PASTO },
        ...overrides,
      })
      .expect(201);
    return res.body as { id: string; uniformItems: string[]; uniformReturnable: boolean; foodDetails: string | null };
  }

  async function quickPerson() {
    const p = await registerPerson(app, { location: PASTO });
    await prisma.personProfile.update({ where: { id: p.person.id }, data: { validationStatus: 'VALIDADO' } });
    return p;
  }

  async function accept(shiftId: string, token: string) {
    await http().post(`/api/shifts/${shiftId}/accept`).set(bearer(token)).expect(201);
    const a = await http().get('/api/assignments/me').set(bearer(token)).expect(200);
    return (a.body as { id: string; shift: { id: string } }[]).find((x) => x.shift.id === shiftId)!.id;
  }

  /** Simula que el turno ya empezó hace unos minutos. */
  async function startNow(shiftId: string) {
    await prisma.shift.update({ where: { id: shiftId }, data: { startsAt: new Date(Date.now() - 5 * 60_000) } });
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await ensureBase(app);
    sectorId = (await prisma.sector.findFirstOrThrow()).id;
    company = await registerCompany(app, { location: PASTO, city: 'Pasto' });
    await validateAccount(app, company.token, company.user.id, 'EMPRESA');
  });
  afterAll(async () => {
    await app.close();
  });

  it('dotación y alimentación: la empresa ve tallas y alergias solo de quienes participan y solo si aplica', async () => {
    const food = await prisma.benefit.findFirstOrThrow({ where: { name: { contains: 'Alimentación' } } });
    const p = await quickPerson();
    await http()
      .patch('/api/persons/me')
      .set(bearer(p.token))
      .send({ sizes: { camisa: 'M', pantalon: '32', calzado: '40', gorra: '' }, dietaryNotes: 'Alergia al maní' })
      .expect(200)
      .expect((r) => {
        expect(r.body.sizes).toEqual({ camisa: 'M', pantalon: '32', calzado: '40' });
        expect(r.body.dietaryNotes).toBe('Alergia al maní');
      });
    await http().patch('/api/persons/me').set(bearer(p.token)).send({ sizes: { camisa: '<script>' } }).expect(400);

    const withKit = await createShift({ uniformItems: ['CAMISA', 'CALZADO'], uniformReturnable: true, foodDetails: 'Almuerzo y refrigerio', benefitIds: [food.id] });
    expect(withKit.uniformItems).toEqual(['CAMISA', 'CALZADO']);
    expect(withKit.uniformReturnable).toBe(true);
    await http().post('/api/shifts').set(bearer(company.token)).send({ sectorId, title: 'Prenda inválida', description: 'Prueba de validación.', startsAt: inMinutes(9000), endsAt: inMinutes(9100), paymentType: 'FIJO', amount: 90000, requiredSlots: 1, uniformItems: ['CORBATA'], location: { address: 'X', city: 'Pasto', ...PASTO } }).expect(400);

    const plain = await createShift();
    await accept(withKit.id, p.token);
    const plainAssignment = await accept(plain.id, p.token);

    const kit = await http().get(`/api/shifts/${withKit.id}`).set(bearer(company.token)).expect(200);
    expect(kit.body.assignments[0].person.sizes).toEqual({ camisa: 'M', pantalon: '32', calzado: '40' });
    expect(kit.body.assignments[0].person.dietaryNotes).toBe('Alergia al maní');
    // La persona ve qué dotación y comida recibirá
    const forPerson = await http().get(`/api/shifts/${withKit.id}`).set(bearer(p.token)).expect(200);
    expect(forPerson.body.foodDetails).toBe('Almuerzo y refrigerio');

    // Turno sin dotación ni alimentación: no se exponen datos sensibles
    const noKit = await http().get(`/api/shifts/${plain.id}`).set(bearer(company.token)).expect(200);
    expect(noKit.body.assignments[0].person.sizes).toBeNull();
    expect(noKit.body.assignments[0].person.dietaryNotes).toBeNull();

    // Quien cancela deja de exponer sus datos
    await http().post(`/api/assignments/${plainAssignment}/cancel`).set(bearer(p.token)).send({}).expect(200);
    const kitAfter = await http().get(`/api/shifts/${withKit.id}`).set(bearer(company.token)).expect(200);
    expect(kitAfter.body.assignments[0].person.dietaryNotes).toBe('Alergia al maní');
  });

  it('aviso de turno próximo: llega una sola vez a la persona y a la empresa', async () => {
    const shift = await createShift({}, 40);
    const p = await quickPerson();
    await accept(shift.id, p.token);
    const reminders = app.get(ShiftRemindersService);
    await reminders.tick();
    await reminders.tick();
    await new Promise((r) => setTimeout(r, 200)); // las notificaciones se guardan en segundo plano
    const forPerson = await prisma.notification.count({ where: { userId: p.user.id, type: 'TURNO_PROXIMO' } });
    const forCompany = await prisma.notification.count({ where: { userId: company.user.id, type: 'TURNO_PROXIMO', data: { path: ['shiftId'], equals: shift.id } } });
    expect(forPerson).toBe(1);
    expect(forCompany).toBe(1);
  });

  it('llegada y salida: ventana de llegada, ubicación opcional, permisos; el turno solo se cierra cuando la empresa lo confirma', async () => {
    const far = await createShift();
    const p = await quickPerson();
    const farAssignment = await accept(far.id, p.token);
    const early = await http().post(`/api/assignments/${farAssignment}/check-in`).set(bearer(p.token)).send({}).expect(409);
    expect(early.body.message).toMatch(/desde las/);

    const shift = await createShift({ requiredSlots: 1 }, 40);
    const other = await quickPerson();
    const id = await accept(shift.id, p.token);
    // Otra persona no puede marcar la llegada ajena
    await http().post(`/api/assignments/${id}/check-in`).set(bearer(other.token)).send({}).expect(404);
    await http().post(`/api/assignments/${id}/check-out`).set(bearer(p.token)).send({}).expect(409);

    const res = await http().post(`/api/assignments/${id}/check-in`).set(bearer(p.token)).send({ lat: PASTO.lat + 0.001, lng: PASTO.lng }).expect(200);
    expect(res.body.status).toBe('EN_CURSO');
    expect(res.body.checkInMeters).toBeGreaterThan(50);
    expect(res.body.checkInMeters).toBeLessThan(200);
    await http().post(`/api/assignments/${id}/check-in`).set(bearer(p.token)).send({}).expect(409);
    // Llegar antes de la hora no cierra el turno a nuevas personas
    expect((await prisma.shift.findUniqueOrThrow({ where: { id: shift.id } })).status).toBe('CUPO_COMPLETO');

    await startNow(shift.id);
    await app.get(ShiftRemindersService).tick();
    expect((await prisma.shift.findUniqueOrThrow({ where: { id: shift.id } })).status).toBe('EN_CURSO');

    // Sigue en "próximos" mientras esté en curso
    const mine = await http().get('/api/assignments/me').set(bearer(p.token)).expect(200);
    expect(mine.body.find((a: { id: string }) => a.id === id).status).toBe('EN_CURSO');

    await http().post(`/api/assignments/${id}/check-out`).set(bearer(p.token)).send({}).expect(200);
    // Aunque ya no quede nadie pendiente, la empresa debe confirmar el fin del turno
    expect((await prisma.shift.findUniqueOrThrow({ where: { id: shift.id } })).status).toBe('EN_CURSO');
    await http().post(`/api/shifts/${shift.id}/finish`).set(bearer(company.token)).expect(200);
    const closed = await prisma.shift.findUniqueOrThrow({ where: { id: shift.id } });
    expect(closed.status).toBe('FINALIZADO');
    expect(closed.finishedAt).not.toBeNull();
  });

  it('la empresa registra llegadas, inasistencias y finaliza el turno', async () => {
    const shift = await createShift({ requiredSlots: 3 }, 40);
    const [a, b, c] = [await quickPerson(), await quickPerson(), await quickPerson()];
    const ida = await accept(shift.id, a.token);
    const idb = await accept(shift.id, b.token);
    const idc = await accept(shift.id, c.token);

    await http().post(`/api/assignments/${idc}/no-show`).set(bearer(company.token)).expect(409);
    await http().post(`/api/shifts/${shift.id}/finish`).set(bearer(company.token)).expect(409);
    // La persona no puede marcar inasistencias ni finalizar
    await http().post(`/api/assignments/${ida}/no-show`).set(bearer(a.token)).expect(403);

    await startNow(shift.id);
    const byCompany = await http().post(`/api/assignments/${ida}/check-in`).set(bearer(company.token)).send({}).expect(200);
    expect(byCompany.body.status).toBe('EN_CURSO');
    expect((await prisma.shift.findUniqueOrThrow({ where: { id: shift.id } })).status).toBe('EN_CURSO');
    await http().post(`/api/assignments/${idc}/no-show`).set(bearer(company.token)).expect(200);

    const fin = await http().post(`/api/shifts/${shift.id}/finish`).set(bearer(company.token)).expect(200);
    expect(fin.body).toMatchObject({ status: 'FINALIZADO', finished: 1, noShows: 1 });
    const detail = await http().get(`/api/shifts/${shift.id}`).set(bearer(company.token)).expect(200);
    const byId = Object.fromEntries(detail.body.assignments.map((x: { id: string; status: string }) => [x.id, x]));
    expect(byId[ida]).toMatchObject({ status: 'FINALIZADA', startedBy: 'EMPRESA', finishedBy: 'EMPRESA' });
    expect(byId[idb].status).toBe('NO_ASISTIO');
    expect(byId[idc].status).toBe('NO_ASISTIO');
    await http().post(`/api/shifts/${shift.id}/finish`).set(bearer(company.token)).expect(409);

    const history = await http().get('/api/assignments/me?view=historial').set(bearer(b.token)).expect(200);
    expect(history.body.find((x: { id: string }) => x.id === idb).status).toBe('NO_ASISTIO');
  });
});
