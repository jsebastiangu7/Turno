import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { deflateSync } from 'node:zlib';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import { bearer, createTestApp, ensureBase, registerCompany, registerPerson, validateAccount } from './helpers.js';

// Ciudad propia para no interferir con los candidatos de otras pruebas
const TUNJA = { lat: 5.5353, lng: -73.3678 };
const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

/** PNG válido de 20×10 con una línea (como la firma que envía el navegador). */
function signaturePng() {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const w = 20;
  const h = 10;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA
  const rows: number[] = [];
  for (let y = 0; y < h; y++) {
    rows.push(0);
    for (let x = 0; x < w; x++) rows.push(0, 0, 0, y === 5 ? 255 : 0);
  }
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.from(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

describe('Cierre de turno: cuenta de cobro, pago y calificación (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let sectorId: string;
  let company: Awaited<ReturnType<typeof registerCompany>>;
  const http = () => request(app.getHttpServer());
  let day = 0;

  async function quickPerson() {
    const p = await registerPerson(app, { location: TUNJA });
    await prisma.personProfile.update({ where: { id: p.person.id }, data: { validationStatus: 'VALIDADO' } });
    return p;
  }

  /** Turno que ya empezó, con las personas dadas con llegada registrada. */
  async function workedShift(people: { token: string }[], overrides: Record<string, unknown> = {}, absent: { token: string }[] = []) {
    const start = (day += 1) * 1440 + 50_000;
    const res = await http()
      .post('/api/shifts')
      .set(bearer(company.token))
      .send({
        sectorId,
        title: 'Logística de evento',
        description: 'Montaje y atención en evento corporativo.',
        startsAt: inMinutes(start),
        endsAt: inMinutes(start + 300),
        paymentType: 'FIJO',
        amount: 120000,
        requiredSlots: people.length + absent.length + 1,
        location: { address: 'Plaza de Bolívar', city: 'Tunja', ...TUNJA },
        ...overrides,
      })
      .expect(201);
    const shiftId = res.body.id as string;
    const ids: string[] = [];
    for (const p of people) {
      await http().post(`/api/shifts/${shiftId}/accept`).set(bearer(p.token)).expect(201);
      const mine = await http().get('/api/assignments/me').set(bearer(p.token)).expect(200);
      ids.push(mine.body.find((x: { shift: { id: string } }) => x.shift.id === shiftId).id);
    }
    for (const p of absent) await http().post(`/api/shifts/${shiftId}/accept`).set(bearer(p.token)).expect(201);
    // Simula que el turno empezó hace 5 minutos y dura 5 horas
    const startsAt = new Date(Date.now() - 5 * 60_000);
    await prisma.shift.update({ where: { id: shiftId }, data: { startsAt, endsAt: new Date(startsAt.getTime() + 5 * 3_600_000) } });
    for (const id of ids) await http().post(`/api/assignments/${id}/check-in`).set(bearer(company.token)).send({}).expect(200);
    return { shiftId, ids };
  }

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await ensureBase(app);
    sectorId = (await prisma.sector.findFirstOrThrow()).id;
    company = await registerCompany(app, { location: TUNJA, city: 'Tunja', corporateEmail: 'pagos@empresa.test' });
    await validateAccount(app, company.token, company.user.id, 'EMPRESA');
  });
  afterAll(async () => {
    await app.close();
  });

  it('flujo completo: fin confirmado → firma → medio de pago → cierre → pago confirmado → calificaciones', async () => {
    const p = await quickPerson();
    const intruder = await quickPerson();
    const { shiftId, ids } = await workedShift([p]);

    const fin = await http().post(`/api/shifts/${shiftId}/finish`).set(bearer(company.token)).expect(200);
    expect(fin.body.billingStatements).toHaveLength(1);
    const billingId = fin.body.billingStatements[0] as string;

    // La persona recibe la notificación para firmar, enlazada a su cuenta de cobro
    // Las notificaciones se envían en segundo plano
    const n = await vi.waitFor(() => prisma.notification.findFirstOrThrow({ where: { userId: p.user.id, type: 'FIRMAR_CUENTA_COBRO' } }));
    expect(n.data).toMatchObject({ billingId, shiftId });

    const view = await http().get(`/api/billing/${billingId}`).set(bearer(p.token)).expect(200);
    expect(view.body).toMatchObject({ status: 'PENDIENTE_FIRMA', amount: 120000, actions: { sign: true, rate: false } });
    await http().get(`/api/billing/${billingId}`).set(bearer(intruder.token)).expect(404);
    // La empresa no puede elegir medio de pago antes de la firma
    await http().post(`/api/billing/${billingId}/payment-method`).set(bearer(company.token)).send({ method: 'EFECTIVO' }).expect(409);
    await http().get(`/api/billing/${billingId}/document`).set(bearer(company.token)).expect(409);

    // Firma inválida
    await http().post(`/api/billing/${billingId}/sign`).set(bearer(p.token)).send({ signature: 'data:image/png;base64,AAAA' }).expect(400);
    await http().post(`/api/billing/${billingId}/sign`).set(bearer(company.token)).send({ signature: signaturePng() }).expect(403);

    const signed = await http().post(`/api/billing/${billingId}/sign`).set(bearer(p.token)).send({ signature: signaturePng() }).expect(200);
    expect(signed.body).toMatchObject({ status: 'FIRMADA', hasDocument: true });
    await http().post(`/api/billing/${billingId}/sign`).set(bearer(p.token)).send({ signature: signaturePng() }).expect(409);
    const doc = await http().get(`/api/billing/${billingId}/document`).set(bearer(company.token)).expect(200);
    expect(doc.body.url).toContain('cuenta-de-cobro');
    await vi.waitFor(async () => expect(await prisma.notification.count({ where: { userId: company.user.id, type: 'CUENTA_COBRO_FIRMADA' } })).toBe(1));

    // La empresa no puede cerrar sin elegir medio de pago ni calificar antes
    await http().post(`/api/billing/${billingId}/close`).set(bearer(company.token)).expect(409);
    await http().post(`/api/billing/${billingId}/rating`).set(bearer(company.token)).send({ score: 5 }).expect(409);
    await http().post(`/api/billing/${billingId}/payment-method`).set(bearer(company.token)).send({ method: 'CHEQUE' }).expect(400);
    const chosen = await http().post(`/api/billing/${billingId}/payment-method`).set(bearer(company.token)).send({ method: 'TRANSFERENCIA' }).expect(200);
    expect(chosen.body).toMatchObject({ paymentMethod: 'TRANSFERENCIA', actions: { close: true, rate: true } });

    await http().post(`/api/billing/${billingId}/rating`).set(bearer(company.token)).send({ score: 6 }).expect(400);
    const rated = await http().post(`/api/billing/${billingId}/rating`).set(bearer(company.token)).send({ score: 4, comment: 'Muy puntual' }).expect(200);
    expect(rated.body.myRating).toEqual({ score: 4, comment: 'Muy puntual' });
    await http().post(`/api/billing/${billingId}/rating`).set(bearer(company.token)).send({ score: 5 }).expect(409);
    const profile = await prisma.personProfile.findUniqueOrThrow({ where: { userId: p.user.id } });
    expect(Number(profile.ratingAvg)).toBe(4);
    expect(profile.ratingCount).toBe(1);
    // La reseña queda para moderación
    expect((await prisma.ratingComment.findFirstOrThrow({ where: { body: 'Muy puntual' } })).status).toBe('PENDIENTE_MODERACION');

    // La persona aún no puede confirmar ni calificar
    await http().post(`/api/billing/${billingId}/confirm-payment`).set(bearer(p.token)).expect(409);
    await http().post(`/api/billing/${billingId}/rating`).set(bearer(p.token)).send({ score: 5 }).expect(409);

    await http().post(`/api/billing/${billingId}/close`).set(bearer(company.token)).expect(200).expect((r) => expect(r.body.status).toBe('PAGO_INFORMADO'));
    await http().post(`/api/billing/${billingId}/payment-method`).set(bearer(company.token)).send({ method: 'EFECTIVO' }).expect(409);
    await vi.waitFor(async () => expect(await prisma.notification.count({ where: { userId: p.user.id, type: 'CONFIRMAR_PAGO' } })).toBe(1));

    const forPerson = await http().get(`/api/billing/${billingId}`).set(bearer(p.token)).expect(200);
    expect(forPerson.body.actions).toMatchObject({ confirmPayment: true, reportUnpaid: true, rate: false });
    const confirmed = await http().post(`/api/billing/${billingId}/confirm-payment`).set(bearer(p.token)).expect(200);
    expect(confirmed.body).toMatchObject({ status: 'PAGO_CONFIRMADO', actions: { rate: true, reportUnpaid: false } });
    await http().post(`/api/billing/${billingId}/report-unpaid`).set(bearer(p.token)).send({ message: 'No me ha llegado nada' }).expect(409);

    await http().post(`/api/billing/${billingId}/rating`).set(bearer(p.token)).send({ score: 5 }).expect(200);
    const comp = await prisma.company.findUniqueOrThrow({ where: { userId: company.user.id } });
    expect(Number(comp.ratingAvg)).toBe(5);

    // Estado visible en "mis turnos" y en el detalle del turno de la empresa
    const history = await http().get('/api/assignments/me?view=historial').set(bearer(p.token)).expect(200);
    expect(history.body.find((x: { id: string }) => x.id === ids[0]).billing).toMatchObject({ id: billingId, status: 'PAGO_CONFIRMADO' });
    const detail = await http().get(`/api/shifts/${shiftId}`).set(bearer(company.token)).expect(200);
    expect(detail.body.assignments[0]).toMatchObject({ finalAmount: 120000, billing: { id: billingId, status: 'PAGO_CONFIRMADO', paymentMethod: 'TRANSFERENCIA' } });
  });

  it('pago no recibido: envía la solicitud al correo de la empresa, permite calificar y luego confirmar', async () => {
    const p = await quickPerson();
    const noShow = await quickPerson();
    // Turno por hora: 15.000/h × 5 h = 75.000
    const { shiftId } = await workedShift([p], { amount: 15000, rateUnit: 'POR_HORA' }, [noShow]);
    const fin = await http().post(`/api/shifts/${shiftId}/finish`).set(bearer(company.token)).expect(200);
    // Solo quien trabajó recibe cuenta de cobro
    expect(fin.body).toMatchObject({ finished: 1, noShows: 1 });
    expect(fin.body.billingStatements).toHaveLength(1);
    const billingId = fin.body.billingStatements[0] as string;

    const view = await http().get(`/api/billing/${billingId}`).set(bearer(p.token)).expect(200);
    expect(view.body).toMatchObject({ amount: 75000, rateUnit: 'POR_HORA', hours: 5 });

    await http().post(`/api/billing/${billingId}/report-unpaid`).set(bearer(p.token)).send({ message: 'Todavía no me pagan' }).expect(409);
    await http().post(`/api/billing/${billingId}/sign`).set(bearer(p.token)).send({ signature: signaturePng() }).expect(200);
    await http().post(`/api/billing/${billingId}/payment-method`).set(bearer(company.token)).send({ method: 'EFECTIVO' }).expect(200);
    await http().post(`/api/billing/${billingId}/close`).set(bearer(company.token)).expect(200);

    const sent: { to: string; subject: string; text: string; replyTo?: string }[] = [];
    const notifications = app.get(NotificationsService);
    const spy = vi.spyOn(notifications, 'sendEmail').mockImplementation(async (m) => {
      sent.push(m);
    });
    await http().post(`/api/billing/${billingId}/report-unpaid`).set(bearer(p.token)).send({ message: 'corto' }).expect(400);
    const res = await http()
      .post(`/api/billing/${billingId}/report-unpaid`)
      .set(bearer(p.token))
      .send({ message: 'Al terminar el turno no me entregaron el efectivo acordado.' })
      .expect(200);
    spy.mockRestore();
    expect(res.body).toMatchObject({ status: 'PAGO_NO_RECIBIDO', emailSent: true, actions: { rate: true, confirmPayment: true } });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('pagos@empresa.test');
    expect(sent[0].replyTo).toBe(p.user.email);
    expect(sent[0].text).toContain('no me entregaron el efectivo');
    expect(sent[0].text).toContain('$75.000');
    await vi.waitFor(async () => expect(await prisma.notification.count({ where: { userId: company.user.id, type: 'PAGO_NO_RECIBIDO' } })).toBe(1));
    await http().post(`/api/billing/${billingId}/report-unpaid`).set(bearer(p.token)).send({ message: 'Otra vez sin respuesta de la empresa' }).expect(409);

    await http().post(`/api/billing/${billingId}/rating`).set(bearer(p.token)).send({ score: 1, comment: 'No pagaron' }).expect(200);
    // Si después le pagan, puede confirmarlo
    await http().post(`/api/billing/${billingId}/confirm-payment`).set(bearer(p.token)).expect(200).expect((r) => expect(r.body.status).toBe('PAGO_CONFIRMADO'));
  });
});
