import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  bearer,
  createTestApp,
  ensureBase,
  registerCompany,
  registerPerson,
  validateAccount,
} from './helpers.js';

// Zona de pruebas aislada (Cali) para que los datos de otros archivos no interfieran.
const CALI = { lat: 3.4516, lng: -76.532 };
const CALI_2KM = { lat: 3.4696, lng: -76.532 }; // ~2 km al norte
const CALI_8KM = { lat: 3.5236, lng: -76.532 }; // ~8 km al norte
const MEDELLIN = { lat: 6.2442, lng: -75.5812 }; // ~330 km

const inDays = (d: number, h = 0) =>
  new Date(Date.now() + d * 86_400_000 + h * 3_600_000).toISOString();

describe('Marketplace de turnos (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let sectorId: string;
  let company: Awaited<ReturnType<typeof registerCompany>>;

  const http = () => request(app.getHttpServer());

  const shiftBody = (overrides: Record<string, unknown> = {}) => ({
    sectorId,
    title: 'Meseros evento corporativo',
    description: 'Servicio de meseros para cena de gala con 300 invitados.',
    startsAt: inDays(3),
    endsAt: inDays(3, 6),
    paymentType: 'FIJO',
    amount: 120000,
    requiredSlots: 5,
    requirements: ['Camisa blanca', 'Pantalón negro'],
    location: {
      locationName: 'Centro de Eventos Valle',
      address: 'Av. 6N # 23-50',
      city: 'Cali',
      ...CALI,
    },
    ...overrides,
  });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await ensureBase(app);
    sectorId = (await prisma.sector.findFirstOrThrow()).id;
    company = await registerCompany(app, { location: CALI, city: 'Cali' });
  });
  afterAll(async () => {
    await app.close();
  });

  it('una empresa sin validar puede guardar borradores pero no publicar', async () => {
    await http()
      .post('/api/shifts')
      .set(bearer(company.token))
      .send(shiftBody())
      .expect(403);
    const draft = await http()
      .post('/api/shifts')
      .set(bearer(company.token))
      .send(shiftBody({ publish: false }))
      .expect(201);
    expect(draft.body.status).toBe('BORRADOR');
    await http()
      .post(`/api/shifts/${draft.body.id}/publish`)
      .set(bearer(company.token))
      .expect(403);
  });

  it('RBAC: una persona no crea turnos y una empresa no consulta el feed de personas', async () => {
    const p = await registerPerson(app, { location: CALI_2KM });
    await http().post('/api/shifts').set(bearer(p.token)).send(shiftBody()).expect(403);
    await http().get('/api/shifts/nearby').set(bearer(company.token)).expect(403);
    await http().get('/api/shifts/admin/all').set(bearer(company.token)).expect(403);
  });

  describe('con empresa validada', () => {
    let nearShiftId: string;
    let farShiftId: string;

    beforeAll(async () => {
      await validateAccount(app, company.token, company.user.id, 'EMPRESA');
    });

    it('publica un turno multi-cupo con la ubicación del evento (no la de la sede)', async () => {
      const res = await http()
        .post('/api/shifts')
        .set(bearer(company.token))
        .send(shiftBody({ location: { locationName: 'Coliseo', address: 'Calle 5 # 40-10', city: 'Cali', ...CALI_8KM } }))
        .expect(201);
      expect(res.body).toMatchObject({
        status: 'PUBLICADO',
        requiredSlots: 5,
        filledSlots: 0,
        availableSlots: 5,
        address: 'Calle 5 # 40-10',
        locationName: 'Coliseo',
      });
      const [row] = await prisma.$queryRaw<{ lat: number }[]>`
        SELECT ST_Y(location::geometry) AS lat FROM shifts WHERE id = ${res.body.id}::uuid`;
      expect(row.lat).toBeCloseTo(CALI_8KM.lat, 4);
    });

    it('puede usar la ubicación de la empresa', async () => {
      const res = await http()
        .post('/api/shifts')
        .set(bearer(company.token))
        .send(shiftBody({ title: 'Logística en sede', location: { useCompanyLocation: true } }))
        .expect(201);
      nearShiftId = res.body.id;
      expect(res.body.city).toBe('Cali');
    });

    it('rechaza fechas inválidas o demasiado cercanas', async () => {
      await http()
        .post('/api/shifts')
        .set(bearer(company.token))
        .send(shiftBody({ startsAt: inDays(3, 5), endsAt: inDays(3, 1) }))
        .expect(400);
      await http()
        .post('/api/shifts')
        .set(bearer(company.token))
        .send(shiftBody({ startsAt: inDays(0, 0.1), endsAt: inDays(0, 4) }))
        .expect(400);
    });

    it('la distancia ordena pero no excluye: un turno lejano sigue apareciendo', async () => {
      const far = await http()
        .post('/api/shifts')
        .set(bearer(company.token))
        .send(shiftBody({ title: 'Evento en Medellín', amount: 300000, location: { address: 'Cra 43A # 1-50', city: 'Medellín', ...MEDELLIN } }))
        .expect(201);
      farShiftId = far.body.id;

      const p = await registerPerson(app, { location: CALI });
      const res = await http()
        .get('/api/shifts/search?sort=distancia&pageSize=100')
        .set(bearer(p.token))
        .expect(200);
      const ids = res.body.items.map((i: { id: string }) => i.id);
      expect(ids).toContain(nearShiftId);
      expect(ids).toContain(farShiftId);
      expect(ids.indexOf(nearShiftId)).toBeLessThan(ids.indexOf(farShiftId));
      const farItem = res.body.items.find((i: { id: string }) => i.id === farShiftId);
      expect(farItem.distanceKm).toBeGreaterThan(250);

      // Con distancia máxima explícita, el lejano sí se filtra
      const limited = await http()
        .get('/api/shifts/search?maxKm=20&pageSize=100')
        .set(bearer(p.token))
        .expect(200);
      expect(limited.body.items.map((i: { id: string }) => i.id)).not.toContain(farShiftId);
    });

    it('feed cercano: expande el radio y marca lo que queda fuera del radio máximo', async () => {
      const p = await registerPerson(app, { location: CALI });
      const res = await http().get('/api/shifts/nearby').set(bearer(p.token)).expect(200);
      expect(res.body.expansion.length).toBeGreaterThan(0);
      const near = res.body.items.find((i: { id: string }) => i.id === nearShiftId);
      const far = res.body.items.find((i: { id: string }) => i.id === farShiftId);
      expect(near).toBeDefined();
      expect(near.outsideMaxRadius).toBe(false);
      // Hay menos de minFeedResults turnos dentro de 50 km → se completa con el más cercano fuera del radio
      expect(far).toBeDefined();
      expect(far.outsideMaxRadius).toBe(true);
    });

    it('privacidad: la persona no ve dirección exacta ni coordenadas antes de ser asignada', async () => {
      const p = await registerPerson(app, { location: CALI_2KM });
      const list = await http().get('/api/shifts/nearby').set(bearer(p.token)).expect(200);
      for (const item of list.body.items) {
        expect(item.address).toBeNull();
        expect(item).not.toHaveProperty('location');
        expect(item).not.toHaveProperty('lat');
      }
      const detail = await http()
        .get(`/api/shifts/${nearShiftId}`)
        .set(bearer(p.token))
        .expect(200);
      expect(detail.body.address).toBeNull();
      expect(detail.body.distanceKm).toBeGreaterThan(0);
      expect(detail.body.canAccept).toBe(false); // persona aún sin validar
    });

    it('candidatos: solo personas validadas, ordenadas por ranking con radio progresivo', async () => {
      const shift = await http()
        .post('/api/shifts')
        .set(bearer(company.token))
        .send(shiftBody({ title: 'Un cupo de bartender', requiredSlots: 1, location: { address: 'Plaza', city: 'Cali', ...CALI } }))
        .expect(201);

      const close = await registerPerson(app, { location: CALI_2KM, firstName: 'Cercana' });
      const farther = await registerPerson(app, { location: CALI_8KM, firstName: 'Lejana' });
      await registerPerson(app, { location: CALI, firstName: 'SinValidar' });
      await validateAccount(app, close.token, close.user.id, 'PERSONA');
      await validateAccount(app, farther.token, farther.user.id, 'PERSONA');

      const res = await http()
        .get(`/api/shifts/${shift.body.id}/candidates`)
        .set(bearer(company.token))
        .expect(200);
      const names = res.body.candidates.map((c: { name: string }) => c.name);
      expect(names).not.toContain('SinValidar G.');
      // 1 cupo → basta el primer radio con una persona elegible (3 km)
      expect(res.body.radiusKm).toBe(3);
      expect(names[0]).toBe('Cercana G.');
      expect(res.body.candidates[0]).not.toHaveProperty('phone');

      // Con más cupos, el radio se amplía hasta encontrar a la segunda persona
      await http()
        .patch(`/api/shifts/${shift.body.id}`)
        .set(bearer(company.token))
        .send({ requiredSlots: 2 })
        .expect(200);
      const res2 = await http()
        .get(`/api/shifts/${shift.body.id}/candidates`)
        .set(bearer(company.token))
        .expect(200);
      expect(res2.body.radiusKm).toBe(10);
      expect(res2.body.candidates.map((c: { name: string }) => c.name).slice(0, 2)).toEqual(['Cercana G.', 'Lejana G.']);
    });

    it('cupos: nunca por debajo de los ocupados; el estado se recalcula', async () => {
      await prisma.$executeRaw`UPDATE shifts SET filled_slots = 2, status = 'ABIERTO' WHERE id = ${nearShiftId}::uuid`;
      await http()
        .patch(`/api/shifts/${nearShiftId}`)
        .set(bearer(company.token))
        .send({ requiredSlots: 1 })
        .expect(409);
      const full = await http()
        .patch(`/api/shifts/${nearShiftId}`)
        .set(bearer(company.token))
        .send({ requiredSlots: 2 })
        .expect(200);
      expect(full.body.status).toBe('CUPO_COMPLETO');
      expect(full.body.availableSlots).toBe(0);
      const reopened = await http()
        .patch(`/api/shifts/${nearShiftId}`)
        .set(bearer(company.token))
        .send({ requiredSlots: 4 })
        .expect(200);
      expect(reopened.body.status).toBe('ABIERTO');
      // Lo pactado (pago) no se cambia en un turno publicado
      await http()
        .patch(`/api/shifts/${nearShiftId}`)
        .set(bearer(company.token))
        .send({ amount: 50000 })
        .expect(409);
    });

    it('panel de empresa: resumen de personal requerido, confirmado y disponible', async () => {
      const res = await http().get('/api/shifts/mine').set(bearer(company.token)).expect(200);
      expect(res.body.summary.activeShifts).toBeGreaterThanOrEqual(4);
      expect(res.body.summary.availableSlots).toBe(
        res.body.summary.requiredSlots - res.body.summary.filledSlots,
      );
    });

    it('cancelar un turno lo saca del marketplace', async () => {
      await http()
        .post(`/api/shifts/${farShiftId}/cancel`)
        .set(bearer(company.token))
        .send({ reason: 'Evento aplazado' })
        .expect(201);
      const p = await registerPerson(app, { location: CALI });
      const res = await http().get('/api/shifts/search?pageSize=100').set(bearer(p.token)).expect(200);
      expect(res.body.items.map((i: { id: string }) => i.id)).not.toContain(farShiftId);
      await http().get(`/api/shifts/${farShiftId}`).set(bearer(p.token)).expect(404);
    });
  });
});
