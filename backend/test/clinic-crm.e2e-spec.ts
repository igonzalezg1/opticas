import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Appointment } from '../src/appointments/appointment.entity';
import { zonedInstant } from '../src/appointments/zoned-time';
import { CashSession } from '../src/cash/cash-session.entity';
import { addDays, localDate } from '../src/common/dates';
import { FollowUp, FollowUpType } from '../src/crm/follow-up.entity';
import { Product } from '../src/inventory/product.entity';
import { Stock } from '../src/inventory/stock.entity';
import { LabOrder } from '../src/lab/lab-order.entity';
import { Patient } from '../src/patients/patient.entity';
import { Reservation } from '../src/portal/reservation.entity';
import { Payment, Sale } from '../src/sales/sale.entity';
import {
  addStaff,
  bearer,
  createTestApp,
  registerOptica,
  repo,
  TestOptica,
  UserRole,
} from './helpers';

const TZ = 'America/Mexico_City';

const onlyDate = () =>
  jest.useFakeTimers({
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });

describe('Seguimiento de clientes (e2e)', () => {
  let app: INestApplication<App>;
  let optica: TestOptica;
  let other: TestOptica;
  let seller: { token: string; id: number };
  let today: string;
  const http = () => request(app.getHttpServer());

  const newPatient = (data: Partial<Patient>) =>
    repo(app, Patient).save({
      opticaId: optica.opticaId,
      branchId: optica.branchId,
      firstName: 'Paciente',
      lastName: '',
      ...data,
    });
  const newFollowUp = (
    patientId: number,
    type: FollowUpType,
    dueOn: string,
    extra: Partial<FollowUp> = {},
  ) =>
    repo(app, FollowUp).save({
      opticaId: optica.opticaId,
      branchId: optica.branchId,
      patientId,
      type,
      dueOn,
      status: 'pending',
      ...extra,
    });

  beforeAll(async () => {
    app = await createTestApp();
    optica = await registerOptica(app, 'Óptica CRM', 'dueno@crm.mx');
    other = await registerOptica(app, 'Óptica Lejana', 'dueno@lejana.mx');
    seller = await addStaff(app, optica, 'v@crm.mx', UserRole.Seller);
    today = localDate(new Date(), TZ);
  });

  afterAll(() => app.close());
  afterEach(() => jest.useRealTimers());

  describe('seguimientos', () => {
    let consenting: Patient;
    let optedOut: Patient;
    let noPhone: Patient;
    let ids: Record<string, number>;

    beforeAll(async () => {
      consenting = await newPatient({
        firstName: 'Ana',
        lastName: 'Sí Acepta',
        phone: '3310000001',
      });
      optedOut = await newPatient({
        firstName: 'Beto',
        lastName: 'No Acepta',
        phone: '3310000002',
        marketingConsent: false,
      });
      noPhone = await newPatient({ firstName: 'Cata' });
      ids = {
        overdue: (
          await newFollowUp(consenting.id, 'annual_exam', addDays(today, -5))
        ).id,
        optedOutAnnual: (await newFollowUp(optedOut.id, 'annual_exam', today))
          .id,
        optedOutPickup: (await newFollowUp(optedOut.id, 'pickup', today)).id,
        noPhone: (await newFollowUp(noPhone.id, 'reservation', today)).id,
        upcoming: (
          await newFollowUp(consenting.id, 'warranty', addDays(today, 5))
        ).id,
      };
    });

    it('por omisión lista los pendientes vencidos y de hoy, con su paciente y WhatsApp', async () => {
      const res = await http()
        .get('/api/follow-ups')
        .set(bearer(seller.token))
        .expect(200);
      const items = res.body.items as {
        id: number;
        dueOn: string;
        patient: { fullName: string };
        whatsapp: { body: string; link: string } | null;
      }[];
      expect(items.map((item) => item.id)).toEqual([
        ids.overdue,
        ids.optedOutAnnual,
        ids.optedOutPickup,
        ids.noPhone,
      ]);
      expect(items[0].patient.fullName).toBe('Ana Sí Acepta');
      expect(items[0].whatsapp?.body).toContain('revisión anual');
      expect(items[0].whatsapp?.body).toContain('Óptica CRM');
      expect(items[0].whatsapp?.link).toMatch(
        /^https:\/\/wa\.me\/523310000001\?text=/,
      );
    });

    it('respeta el consentimiento solo en los mensajes promocionales', async () => {
      const res = await http()
        .get('/api/follow-ups')
        .query({ due: 'today' })
        .set(bearer(seller.token))
        .expect(200);
      const byId = new Map(
        (
          res.body.items as {
            id: number;
            whatsapp: { body: string } | null;
          }[]
        ).map((item) => [item.id, item.whatsapp]),
      );
      expect(byId.get(ids.optedOutAnnual)).toBeNull();
      expect(byId.get(ids.optedOutPickup)?.body).toContain('ya están listos');
      expect(byId.get(ids.noPhone)).toBeNull();
    });

    it('filtra por vencimiento, tipo y paciente, y pagina', async () => {
      const count = async (query: Record<string, string | number>) =>
        (
          await http()
            .get('/api/follow-ups')
            .query(query)
            .set(bearer(seller.token))
            .expect(200)
        ).body.total as number;
      expect(await count({ due: 'today' })).toBe(3);
      expect(await count({ due: 'overdue' })).toBe(1);
      expect(await count({ due: 'upcoming' })).toBe(1);
      expect(await count({ due: 'all' })).toBe(5);
      expect(await count({ due: 'all', type: 'pickup' })).toBe(1);
      expect(await count({ due: 'all', patientId: consenting.id })).toBe(2);
      const page = await http()
        .get('/api/follow-ups')
        .query({ due: 'all', limit: 2, page: 2 })
        .set(bearer(seller.token))
        .expect(200);
      expect(page.body.items).toHaveLength(2);
      expect(page.body).toMatchObject({ total: 5, page: 2, limit: 2 });
      await http()
        .get('/api/follow-ups')
        .query({ due: 'mañana' })
        .set(bearer(seller.token))
        .expect(400);
    });

    it('crea seguimientos personalizados', async () => {
      const created = await http()
        .post('/api/follow-ups')
        .set(bearer(seller.token))
        .send({
          patientId: consenting.id,
          dueOn: addDays(today, 2),
          note: 'Preguntar por sus lentes',
        })
        .expect(201);
      expect(created.body).toMatchObject({
        type: 'custom',
        status: 'pending',
        note: 'Preguntar por sus lentes',
      });
      expect(created.body.whatsapp.body).toContain('Preguntar por sus lentes');
      await http()
        .post('/api/follow-ups')
        .set(bearer(seller.token))
        .send({
          patientId: consenting.id,
          dueOn: addDays(today, -1),
          note: 'x',
        })
        .expect(400);
      await http()
        .post('/api/follow-ups')
        .set(bearer(seller.token))
        .send({
          patientId: consenting.id,
          type: 'warranty',
          dueOn: today,
          note: 'x',
        })
        .expect(400);
      await http()
        .post('/api/follow-ups')
        .set(bearer(other.token))
        .send({ patientId: consenting.id, dueOn: today, note: 'x' })
        .expect(404);
    });

    it('cierra, descarta y pospone; no toca los de otra óptica', async () => {
      const done = await http()
        .post(`/api/follow-ups/${ids.overdue}/done`)
        .set(bearer(seller.token))
        .send({ result: 'Agendó cita' })
        .expect(200);
      expect(done.body).toMatchObject({
        status: 'done',
        result: 'Agendó cita',
      });
      const again = await http()
        .post(`/api/follow-ups/${ids.overdue}/done`)
        .set(bearer(seller.token))
        .send({})
        .expect(409);
      expect(again.body.code).toBe('NOT_PENDING');

      await http()
        .post(`/api/follow-ups/${ids.noPhone}/dismiss`)
        .set(bearer(seller.token))
        .expect(200);
      const snoozed = await http()
        .post(`/api/follow-ups/${ids.optedOutAnnual}/snooze`)
        .set(bearer(seller.token))
        .send({ dueOn: addDays(today, 7) })
        .expect(200);
      expect(snoozed.body.dueOn).toBe(addDays(today, 7));
      await http()
        .post(`/api/follow-ups/${ids.optedOutAnnual}/snooze`)
        .set(bearer(seller.token))
        .send({ dueOn: addDays(today, -1) })
        .expect(400);

      for (const action of ['done', 'dismiss', 'snooze']) {
        await http()
          .post(`/api/follow-ups/${ids.upcoming}/${action}`)
          .set(bearer(other.token))
          .send(action === 'snooze' ? { dueOn: today } : {})
          .expect(404);
      }
      const finished = await http()
        .get('/api/follow-ups')
        .query({ status: 'done' })
        .set(bearer(seller.token))
        .expect(200);
      expect(
        (finished.body.items as { id: number }[]).map((item) => item.id),
      ).toEqual([ids.overdue]);
      const foreign = await http()
        .get('/api/follow-ups')
        .query({ due: 'all', status: 'all' })
        .set(bearer(other.token))
        .expect(200);
      expect(foreign.body.total).toBe(0);
    });

    it('resume los conteos del día', async () => {
      await newPatient({
        firstName: 'Prospecto',
        lastName: 'Nuevo',
        phone: '3310000009',
        isProspect: true,
      });
      const contacted = await newPatient({
        firstName: 'Prospecto',
        lastName: 'Contactado',
        phone: '3310000010',
        isProspect: true,
      });
      await newFollowUp(contacted.id, 'portal_lead', today, {
        status: 'done',
      });
      await newFollowUp(consenting.id, 'annual_exam', addDays(today, -2));
      const res = await http()
        .get('/api/crm/summary')
        .set(bearer(seller.token))
        .expect(200);
      expect(res.body).toEqual({
        followUpsToday: 1,
        overdue: 1,
        birthdaysThisWeek: 0,
        uncontactedProspects: 1,
      });
    });
  });

  describe('cumpleaños', () => {
    const birthdays = (days?: number) =>
      http()
        .get('/api/crm/birthdays')
        .query(days === undefined ? {} : { days })
        .set(bearer(seller.token));

    it('cruza el fin de año con los años que cumplen', async () => {
      const make = (firstName: string, birthDate: string, extra = {}) =>
        repo(app, Patient).save({
          opticaId: optica.opticaId,
          branchId: optica.branchId,
          firstName,
          lastName: 'Cumple',
          phone: '3320000000',
          birthDate,
          ...extra,
        });
      await make('Hoy', '2000-12-29');
      await make('Fin', '1985-12-31');
      await make('Sinconsent', '1991-01-01', { marketingConsent: false });
      await make('Inicio', '1990-01-02');
      await make('Limite', '1990-01-05');
      await make('Lejos', '1990-01-06');
      await make('Baja', '1990-01-01', { active: false });
      await repo(app, Patient).save({
        opticaId: other.opticaId,
        branchId: other.branchId,
        firstName: 'Ajeno',
        birthDate: '1990-01-02',
      });
      onlyDate().setSystemTime(new Date('2025-12-29T18:00:00Z'));
      const res = await birthdays().expect(200);
      const items = res.body as {
        date: string;
        turns: number;
        daysUntil: number;
        patient: { fullName: string };
        whatsapp: { body: string } | null;
      }[];
      expect(
        items.map((item) => [item.patient.fullName, item.date, item.turns]),
      ).toEqual([
        ['Hoy Cumple', '2025-12-29', 25],
        ['Fin Cumple', '2025-12-31', 40],
        ['Sinconsent Cumple', '2026-01-01', 35],
        ['Inicio Cumple', '2026-01-02', 36],
        ['Limite Cumple', '2026-01-05', 36],
      ]);
      expect(items[3].daysUntil).toBe(4);
      expect(items[0].whatsapp?.body).toContain('Feliz cumpleaños');
      expect(items[2].whatsapp).toBeNull();
      const justToday = await birthdays(0).expect(200);
      expect(justToday.body).toHaveLength(1);
      const summary = await http()
        .get('/api/crm/summary')
        .set(bearer(seller.token))
        .expect(200);
      expect(summary.body.birthdaysThisWeek).toBe(5);
      await birthdays(61).expect(400);
    });

    it('el 29 de febrero se celebra el 28 en años no bisiestos y el 29 en bisiestos', async () => {
      await repo(app, Patient).save({
        opticaId: optica.opticaId,
        branchId: optica.branchId,
        firstName: 'Bisiesta',
        lastName: 'Cumple',
        birthDate: '1996-02-29',
      });
      onlyDate().setSystemTime(new Date('2025-02-26T18:00:00Z'));
      const common = await birthdays(3).expect(200);
      const commonYear = (
        common.body as {
          date: string;
          turns: number;
          patient: { fullName: string };
        }[]
      ).find((item) => item.patient.fullName === 'Bisiesta Cumple');
      expect(commonYear).toMatchObject({ date: '2025-02-28', turns: 29 });
      jest.useRealTimers();
      onlyDate().setSystemTime(new Date('2024-02-27T18:00:00Z'));
      const leap = await birthdays(3).expect(200);
      const leapYear = (
        leap.body as {
          date: string;
          turns: number;
          patient: { fullName: string };
        }[]
      ).find((item) => item.patient.fullName === 'Bisiesta Cumple');
      expect(leapYear).toMatchObject({ date: '2024-02-29', turns: 28 });
    });

    it('«hoy» de los seguimientos depende de la zona de la sucursal', async () => {
      const branch = await http()
        .post('/api/branches')
        .set(bearer(optica.token))
        .send({ name: 'Tijuana CRM', state: 'BCN', city: 'Tijuana' })
        .expect(201);
      const patient = await repo(app, Patient).save({
        opticaId: optica.opticaId,
        branchId: optica.branchId,
        firstName: 'Zona',
      });
      await repo(app, FollowUp).save({
        opticaId: optica.opticaId,
        patientId: patient.id,
        type: 'custom',
        dueOn: '2026-07-02',
        status: 'pending',
        note: 'zona',
      });
      onlyDate().setSystemTime(new Date('2026-07-02T06:30:00Z'));
      const count = async (branchId: number | undefined, due: string) =>
        (
          await http()
            .get('/api/follow-ups')
            .query({
              due,
              patientId: patient.id,
              ...(branchId ? { branchId } : {}),
            })
            .set(bearer(optica.token))
            .expect(200)
        ).body.total as number;
      expect(await count(undefined, 'today')).toBe(1);
      expect(await count(branch.body.id as number, 'today')).toBe(0);
      expect(await count(branch.body.id as number, 'upcoming')).toBe(1);
    });
  });
});

describe('Tablero de inicio (e2e)', () => {
  let app: INestApplication<App>;
  let owner: TestOptica;
  let stranger: TestOptica;
  let seller: { token: string; id: number };
  let cashier: { token: string; id: number };
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    owner = await registerOptica(app, 'Óptica Tablero', 'dueno@tablero.mx');
    stranger = await registerOptica(app, 'Óptica Sola', 'dueno@sola.mx');
    seller = await addStaff(app, owner, 'v@tablero.mx', UserRole.Seller);
    cashier = await addStaff(app, owner, 'c@tablero.mx', UserRole.Cashier);
    const { opticaId, branchId, userId } = owner;
    const today = localDate(new Date(), TZ);
    const patient = await repo(app, Patient).save({
      opticaId,
      branchId,
      firstName: 'Tablero',
      lastName: 'Paciente',
    });
    const sale = await repo(app, Sale).save({
      opticaId,
      branchId,
      folio: 'V-000001',
      patientId: patient.id,
      sellerId: userId,
      status: 'open',
      total: 2000,
      paid: 800,
    });
    await repo(app, Sale).save({
      opticaId,
      branchId,
      folio: 'V-000002',
      sellerId: userId,
      status: 'paid',
      total: 100,
      paid: 100,
    });
    await repo(app, Sale).save({
      opticaId,
      branchId,
      folio: 'C-000001',
      sellerId: userId,
      status: 'quote',
      total: 9999,
    });
    for (const [amount, voidedAt] of [
      [500, null],
      [300, null],
      [200, new Date()],
    ] as const) {
      await repo(app, Payment).save({
        opticaId,
        branchId,
        saleId: sale.id,
        method: 'cash',
        amount,
        receivedByUserId: userId,
        voidedAt,
      });
    }
    await repo(app, CashSession).save({
      opticaId,
      branchId,
      openedByUserId: userId,
      openingAmount: 500,
    });
    const product = await repo(app, Product).save({
      opticaId,
      kind: 'frame',
      name: 'Armazón Escaso',
      price: 800,
    });
    const plenty = await repo(app, Product).save({
      opticaId,
      kind: 'frame',
      name: 'Armazón Sobrado',
      price: 800,
    });
    await repo(app, Stock).save([
      {
        opticaId,
        branchId,
        productId: product.id,
        quantity: 3,
        reserved: 1,
        minQuantity: 2,
      },
      {
        opticaId,
        branchId,
        productId: plenty.id,
        quantity: 10,
        reserved: 0,
        minQuantity: 2,
      },
    ]);
    await repo(app, Reservation).save({
      opticaId,
      branchId,
      productId: product.id,
      code: 'AP-TABLER',
      price: 800,
      customerName: 'Persona',
      customerPhone: '3300000000',
      status: 'pending',
      expiresAt: new Date(Date.now() + 86_400_000),
      privacyAcceptedAt: new Date(),
    });
    const lab = (
      folio: string,
      status: LabOrder['status'],
      promisedOn: string | null,
    ) =>
      repo(app, LabOrder).save({
        opticaId,
        branchId,
        folio,
        saleId: sale.id,
        status,
        promisedOn,
        prescription: { od: {}, os: {} } as never,
      });
    await lab('L-000001', 'ready', addDays(today, -1));
    await lab('L-000002', 'in_lab', addDays(today, -2));
    await lab('L-000003', 'in_lab', addDays(today, 3));
    await lab('L-000004', 'delivered', addDays(today, -10));
    await repo(app, FollowUp).save([
      {
        opticaId,
        patientId: patient.id,
        type: 'custom',
        dueOn: today,
        status: 'pending',
      },
      {
        opticaId,
        patientId: patient.id,
        type: 'custom',
        dueOn: addDays(today, -3),
        status: 'pending',
      },
      {
        opticaId,
        patientId: patient.id,
        type: 'custom',
        dueOn: addDays(today, 3),
        status: 'pending',
      },
    ]);
    await repo(app, Appointment).save({
      opticaId,
      branchId,
      patientId: patient.id,
      startsAt: zonedInstant(today, 12 * 60, TZ),
      endsAt: zonedInstant(today, 12 * 60 + 30, TZ),
      type: 'exam',
      status: 'scheduled',
    });
  });

  afterAll(() => app.close());

  it('el dueño ve el día completo con los importes', async () => {
    const res = await http()
      .get('/api/dashboard')
      .set(bearer(owner.token))
      .expect(200);
    expect(res.body).toMatchObject({
      timezone: TZ,
      branch: { id: owner.branchId },
      sales: { count: 2, collected: 800 },
      reservationsToConfirm: 1,
      lab: { ready: 1, overdue: 2 },
      followUps: { today: 1, overdue: 1 },
      restock: {
        count: 1,
        items: [{ name: 'Armazón Escaso', available: 2, minQuantity: 2 }],
      },
      cash: { open: true },
    });
    expect(res.body.appointments.count).toBe(1);
    expect(res.body.appointments.items[0].patientName).toBe('Tablero Paciente');
  });

  it('la caja ve los importes y el vendedor no', async () => {
    const asCashier = await http()
      .get('/api/dashboard')
      .set(bearer(cashier.token))
      .expect(200);
    expect(asCashier.body.sales.collected).toBe(800);
    const asSeller = await http()
      .get('/api/dashboard')
      .set(bearer(seller.token))
      .expect(200);
    expect(asSeller.body.sales).toEqual({ count: 2, collected: null });
    expect(asSeller.body.lab).toEqual({ ready: 1, overdue: 2 });
  });

  it('otra óptica y otra sucursal no suman', async () => {
    const empty = await http()
      .get('/api/dashboard')
      .set(bearer(stranger.token))
      .expect(200);
    expect(empty.body).toMatchObject({
      appointments: { count: 0, items: [] },
      sales: { count: 0, collected: 0 },
      reservationsToConfirm: 0,
      lab: { ready: 0, overdue: 0 },
      followUps: { today: 0, overdue: 0 },
      restock: { count: 0, items: [] },
      cash: { open: false },
    });
    const branch = await http()
      .post('/api/branches')
      .set(bearer(owner.token))
      .send({ name: 'Segunda' })
      .expect(201);
    const second = await http()
      .get('/api/dashboard')
      .query({ branchId: branch.body.id })
      .set(bearer(owner.token))
      .expect(200);
    expect(second.body.sales).toEqual({ count: 0, collected: 0 });
    expect(second.body.cash.open).toBe(false);
    await http()
      .get('/api/dashboard')
      .query({ branchId: owner.branchId })
      .set(bearer(stranger.token))
      .expect(404);
  });
});
