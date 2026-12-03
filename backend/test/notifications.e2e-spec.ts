import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Appointment } from '../src/appointments/appointment.entity';
import { AppointmentsService } from '../src/appointments/appointments.service';
import { addDays, localDate } from '../src/common/dates';
import { SIMULATED_CODE } from '../src/common/simulated';
import { InboxService } from '../src/inbox/inbox.service';
import { UserNotification } from '../src/inbox/user-notification.entity';
import { Reservation } from '../src/portal/reservation.entity';
import { ReservationsService } from '../src/portal/reservations.service';
import {
  addStaff,
  bearer,
  connectRealtime,
  createAdminSession,
  createTestApp,
  listen,
  PASSWORD,
  registerCustomer,
  registerOptica,
  repo,
  TestCustomer,
  TestOptica,
  TestSocket,
  uploadTestFile,
  UserRole,
} from './helpers';

const rx = {
  od: { sphere: -1.5, cylinder: -0.5, axis: 90, add: null },
  os: { sphere: -1.25, cylinder: null, axis: null, add: null },
};

interface Item {
  id: number;
  type: string;
  title: string;
  body: string;
  refType: string | null;
  refId: number | null;
  data: Record<string, unknown> | null;
  readAt: string | null;
}

describe('Notificaciones (e2e)', () => {
  let app: INestApplication<App>;
  let optica: TestOptica;
  let rival: TestOptica;
  let seller: { token: string; id: number };
  let northSeller: { token: string; id: number };
  let cashier: { token: string; id: number };
  let lab: { token: string; id: number };
  let ana: TestCustomer;
  let beto: TestCustomer;
  let admin: Record<string, string>;
  let productId: number;
  const http = () => request(app.getHttpServer());

  const inbox = async (session: Record<string, string>): Promise<Item[]> =>
    (await http().get('/api/notifications?limit=100').set(session).expect(200))
      .body.items as Item[];

  const ofType = async (session: Record<string, string>, type: string) =>
    (await inbox(session)).filter((item) => item.type === type);

  const unread = async (session: Record<string, string>) =>
    (
      await http()
        .get('/api/notifications/unread-count')
        .set(session)
        .expect(200)
    ).body.unread as number;

  const reserve = async (customer: TestCustomer = ana) => {
    const res = await http()
      .post('/api/portal/reservations')
      .set(customer.headers)
      .send({ productId, branchId: optica.branchId, acceptPrivacy: true })
      .expect(201);
    return repo(app, Reservation).findOneByOrFail({ code: res.body.code });
  };

  const staff = (token: string) => bearer(token);
  const owner = () => bearer(optica.token);

  beforeAll(async () => {
    app = await createTestApp();
    await listen(app);
    admin = await createAdminSession(app, 'admin@campana.mx');
    optica = await registerOptica(app, 'Óptica Campana', 'dueno@campana.mx');
    rival = await registerOptica(
      app,
      'Óptica Rival Campana',
      'rival@campana.mx',
    );
    await http()
      .post('/api/billing/subscribe')
      .set(owner())
      .send({ plan: 'optica', interval: 'month', tokenId: 'tok_test_4242' })
      .expect(200);
    const north = await http()
      .post('/api/branches')
      .set(owner())
      .send({ name: 'Norte' })
      .expect(201);
    seller = await addStaff(app, optica, 'vende@campana.mx', UserRole.Seller);
    northSeller = await addStaff(
      app,
      optica,
      'norte@campana.mx',
      UserRole.Seller,
      north.body.id,
    );
    cashier = await addStaff(app, optica, 'caja@campana.mx', UserRole.Cashier);
    lab = await addStaff(app, optica, 'lab@campana.mx', UserRole.Lab);
    await http()
      .patch('/api/optica')
      .set(owner())
      .send({ published: true, maxActiveReservations: 10 })
      .expect(200);
    const product = await http()
      .post('/api/products')
      .set(owner())
      .send({
        kind: 'frame',
        name: 'Armazón campana',
        price: 800,
        published: true,
        initialStock: { branchId: optica.branchId, quantity: 30 },
      })
      .expect(201);
    productId = product.body.id as number;
    ana = await registerCustomer(
      app,
      'Ana Campana',
      'ana@campana.mx',
      '3340000001',
    );
    beto = await registerCustomer(
      app,
      'Beto Campana',
      'beto@campana.mx',
      '3340000002',
    );
  });

  afterAll(() => app.close());

  describe('apartados y mensajes', () => {
    let reservation: Reservation;

    it('un apartado nuevo avisa al dueño y a los vendedores de su sucursal, a nadie más', async () => {
      reservation = await reserve();
      for (const session of [owner(), staff(seller.token)]) {
        const [item] = await ofType(session, 'reservation.new');
        expect(item).toMatchObject({
          title: `Apartado nuevo ${reservation.code}`,
          refType: 'reservation',
          refId: reservation.id,
          data: { code: reservation.code, branchId: optica.branchId },
          readAt: null,
        });
        expect(item.body).toContain('Ana Campana');
      }
      for (const session of [
        staff(northSeller.token),
        staff(cashier.token),
        staff(lab.token),
        bearer(rival.token),
        ana.headers,
        beto.headers,
        admin,
      ]) {
        expect(await ofType(session, 'reservation.new')).toEqual([]);
      }
    });

    it('el mensaje del cliente deja una sola sin leer por chat y abrir el chat la marca leída', async () => {
      await http()
        .post(`/api/portal/reservations/${reservation.code}/messages`)
        .set(ana.headers)
        .send({ body: 'Primer mensaje' })
        .expect(201);
      await http()
        .post(`/api/portal/reservations/${reservation.code}/messages`)
        .set(ana.headers)
        .send({ body: 'Segundo mensaje' })
        .expect(201);
      const ownerChat = await ofType(owner(), 'reservation.message');
      expect(ownerChat).toHaveLength(1);
      expect(ownerChat[0]).toMatchObject({
        refType: 'reservation',
        refId: reservation.id,
        readAt: null,
      });
      expect(ownerChat[0].body).toContain('Segundo mensaje');
      expect(
        await ofType(staff(seller.token), 'reservation.message'),
      ).toHaveLength(1);
      expect(
        await ofType(staff(northSeller.token), 'reservation.message'),
      ).toEqual([]);
      expect(await ofType(ana.headers, 'reservation.message')).toEqual([]);

      await http()
        .get(`/api/reservations/${reservation.id}/messages`)
        .set(owner())
        .expect(200);
      expect(
        (await ofType(owner(), 'reservation.message'))[0].readAt,
      ).not.toBeNull();
      expect(
        (await ofType(staff(seller.token), 'reservation.message'))[0].readAt,
      ).toBeNull();

      await http()
        .post(`/api/portal/reservations/${reservation.code}/messages`)
        .set(ana.headers)
        .send({ body: 'Tercero tras leer' })
        .expect(201);
      const again = await ofType(owner(), 'reservation.message');
      expect(again).toHaveLength(2);
      expect(again.filter((item) => !item.readAt)).toHaveLength(1);
    });

    it('el mensaje de la óptica avisa al cliente, una sola sin leer, y abrir el chat la lee', async () => {
      for (const body of ['Hola Ana', 'Seguimos aquí']) {
        await http()
          .post(`/api/reservations/${reservation.id}/messages`)
          .set(staff(seller.token))
          .send({ body })
          .expect(201);
      }
      const items = await ofType(ana.headers, 'reservation.message');
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        refType: 'reservation',
        refId: reservation.id,
        data: { code: reservation.code },
        readAt: null,
      });
      expect(items[0].body).toContain('Seguimos aquí');
      expect(await ofType(beto.headers, 'reservation.message')).toEqual([]);
      expect(
        await ofType(staff(seller.token), 'reservation.message'),
      ).toHaveLength(1);

      await http()
        .get(`/api/portal/reservations/${reservation.code}/messages`)
        .set(ana.headers)
        .expect(200);
      expect(
        (await ofType(ana.headers, 'reservation.message'))[0].readAt,
      ).not.toBeNull();
    });

    it('confirmar, alargar y rechazar avisan al cliente con el dato útil', async () => {
      await http()
        .post(`/api/reservations/${reservation.id}/confirm`)
        .set(staff(seller.token))
        .expect(200);
      await http()
        .post(`/api/reservations/${reservation.id}/extend`)
        .set(staff(seller.token))
        .send({ hours: 24 })
        .expect(200);
      const confirmed = await ofType(ana.headers, 'reservation.confirmed');
      const extended = await ofType(ana.headers, 'reservation.extended');
      expect(confirmed).toHaveLength(1);
      expect(extended).toHaveLength(1);
      expect(extended[0].body).toContain(reservation.code);

      const other = await reserve();
      await http()
        .post(`/api/reservations/${other.id}/reject`)
        .set(staff(seller.token))
        .send({ reason: 'La pieza está dañada' })
        .expect(200);
      const [rejected] = await ofType(ana.headers, 'reservation.rejected');
      expect(rejected.body).toContain('La pieza está dañada');
      expect(rejected).toMatchObject({ refId: other.id });
      expect(await ofType(beto.headers, 'reservation.rejected')).toEqual([]);
      expect(await ofType(owner(), 'reservation.rejected')).toEqual([]);
    });

    it('el cliente que cancela avisa al personal', async () => {
      const mine = await reserve();
      await http()
        .post(`/api/portal/reservations/${mine.code}/cancel`)
        .set(ana.headers)
        .expect(200);
      for (const session of [owner(), staff(seller.token)]) {
        const items = await ofType(session, 'reservation.cancelled');
        expect(items.map((item) => item.refId)).toContain(mine.id);
      }
      expect(
        await ofType(staff(northSeller.token), 'reservation.cancelled'),
      ).toEqual([]);
    });

    it('vencerse avisa al cliente y al personal', async () => {
      const mine = await reserve(beto);
      await repo(app, Reservation).update(mine.id, {
        expiresAt: new Date(Date.now() - 60_000),
      });
      await app.get(ReservationsService).expireDue();
      const forCustomer = await ofType(beto.headers, 'reservation.expired');
      expect(forCustomer).toHaveLength(1);
      expect(forCustomer[0]).toMatchObject({ refId: mine.id });
      const forStaff = await ofType(owner(), 'reservation.expired');
      expect(forStaff.map((item) => item.refId)).toContain(mine.id);
      expect(await ofType(ana.headers, 'reservation.expired')).toEqual([]);
    });

    it('avisa una sola vez que quedan menos de 12 horas', async () => {
      const mine = await reserve(beto);
      await repo(app, Reservation).update(mine.id, {
        createdAt: new Date(Date.now() - 2 * 86_400_000),
        expiresAt: new Date(Date.now() + 6 * 3_600_000),
      });
      const service = app.get(ReservationsService);
      expect(await service.notifyExpiringSoon()).toBe(1);
      expect(await service.notifyExpiringSoon()).toBe(0);
      const items = await ofType(beto.headers, 'reservation.expiring');
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({ refId: mine.id });
      expect(await ofType(owner(), 'reservation.expiring')).toEqual([]);
    });
  });

  describe('citas para recoger', () => {
    it('agendar, cambiar y cancelar avisan al personal; el recordatorio, al cliente', async () => {
      const mine = await reserve();
      const day = addDays(localDate(new Date(), 'America/Mexico_City'), 1);
      const slots = (
        await http()
          .get(`/api/portal/reservations/${mine.code}/availability?date=${day}`)
          .set(ana.headers)
          .expect(200)
      ).body.slots as { startsAt: string }[];
      const path = `/api/portal/reservations/${mine.code}/appointment`;
      await http()
        .post(path)
        .set(ana.headers)
        .send({ startsAt: slots[0].startsAt })
        .expect(201);
      const scheduled = (await ofType(owner(), 'appointment.scheduled')).find(
        (item) => item.data?.code === mine.code,
      );
      expect(scheduled).toMatchObject({ refType: 'appointment' });
      await http()
        .post(path)
        .set(ana.headers)
        .send({ startsAt: slots[2].startsAt })
        .expect(201);
      expect(
        (await ofType(staff(seller.token), 'appointment.rescheduled')).filter(
          (item) => item.data?.code === mine.code,
        ),
      ).toHaveLength(1);

      const appointment = await repo(app, Appointment).findOneByOrFail({
        reservationId: mine.id,
      });
      await repo(app, Appointment).update(appointment.id, {
        startsAt: new Date(Date.now() + 3 * 3_600_000),
        endsAt: new Date(Date.now() + 3.5 * 3_600_000),
        reminderSentAt: null,
      });
      await app.get(AppointmentsService).sendDueReminders();
      const reminders = await ofType(ana.headers, 'appointment.reminder');
      expect(reminders).toHaveLength(1);
      expect(reminders[0]).toMatchObject({
        refType: 'reservation',
        refId: mine.id,
      });
      expect(await ofType(beto.headers, 'appointment.reminder')).toEqual([]);

      await http().delete(path).set(ana.headers).expect(204);
      expect(
        (await ofType(owner(), 'appointment.cancelled')).filter(
          (item) => item.data?.code === mine.code,
        ),
      ).toHaveLength(1);
      expect(
        await ofType(staff(northSeller.token), 'appointment.scheduled'),
      ).toEqual([]);
    });
  });

  describe('contactos, existencias y laboratorio', () => {
    it('un contacto nuevo del portal avisa a dueño y vendedores', async () => {
      await http()
        .post('/api/public/leads')
        .send({
          opticaSlug: optica.slug,
          branchId: optica.branchId,
          name: 'Luis Contacto',
          phone: '3331112233',
          message: 'Quiero cotizar lentes progresivos',
          acceptPrivacy: true,
        })
        .expect(201);
      for (const session of [owner(), staff(seller.token)]) {
        const [item] = await ofType(session, 'lead.new');
        expect(item.body).toContain('Luis Contacto');
        expect(item).toMatchObject({ refType: 'lead' });
      }
      expect(await ofType(staff(northSeller.token), 'lead.new')).toEqual([]);
      expect(await ofType(staff(lab.token), 'lead.new')).toEqual([]);
    });

    it('un producto que baja a su mínimo avisa una vez, sin el autor, mientras siga abajo', async () => {
      const product = await http()
        .post('/api/products')
        .set(owner())
        .send({
          kind: 'frame',
          name: 'Armazón escaso',
          price: 500,
          initialStock: { branchId: optica.branchId, quantity: 6 },
        })
        .expect(201);
      await http()
        .post('/api/inventory/counts')
        .set(owner())
        .send({
          productId: product.body.id,
          branchId: optica.branchId,
          quantity: 6,
          minQuantity: 5,
        })
        .expect(201);
      const lowFor = async (session: Record<string, string>) =>
        (await ofType(session, 'stock.low')).filter(
          (item) => item.refId === product.body.id,
        );
      await http()
        .post('/api/inventory/exits')
        .set(owner())
        .send({
          productId: product.body.id,
          branchId: optica.branchId,
          quantity: 2,
          note: 'Merma de prueba',
        })
        .expect(201);
      expect(await lowFor(owner())).toEqual([]);
      expect(await lowFor(staff(seller.token))).toHaveLength(1);
      expect((await lowFor(staff(seller.token)))[0]).toMatchObject({
        refType: 'product',
        data: { branchId: optica.branchId, available: 4, minQuantity: 5 },
      });
      await http()
        .post('/api/inventory/exits')
        .set(owner())
        .send({
          productId: product.body.id,
          branchId: optica.branchId,
          quantity: 1,
          note: 'Otra merma',
        })
        .expect(201);
      expect(await lowFor(staff(seller.token))).toHaveLength(1);
      expect(await lowFor(staff(northSeller.token))).toEqual([]);
      expect(await lowFor(staff(cashier.token))).toEqual([]);

      await http()
        .post('/api/inventory/counts')
        .set(staff(seller.token))
        .send({
          productId: product.body.id,
          branchId: optica.branchId,
          quantity: 9,
        })
        .expect(201);
      await http()
        .post('/api/inventory/exits')
        .set(staff(seller.token))
        .send({
          productId: product.body.id,
          branchId: optica.branchId,
          quantity: 5,
          note: 'Vendedor baja de nuevo',
        })
        .expect(201);
      expect(await lowFor(owner())).toHaveLength(1);
      expect((await lowFor(staff(seller.token)))[0].readAt).toBeNull();
    });

    it('una orden nueva avisa a laboratorio y dueño (sin el autor); lista, a vendedores y dueño', async () => {
      const fileId = await uploadTestFile(app, optica.token);
      const sale = await http()
        .post('/api/sales')
        .set(staff(seller.token))
        .send({
          status: 'sale',
          branchId: optica.branchId,
          prescription: rx,
          prescriptionFileId: fileId,
          items: [{ productId, quantity: 1 }],
          labOrder: {},
        })
        .expect(201);
      const orderId = sale.body.labOrders[0].id as number;
      const forLab = await ofType(staff(lab.token), 'lab.new');
      expect(forLab).toHaveLength(1);
      expect(forLab[0]).toMatchObject({ refType: 'lab_order', refId: orderId });
      expect(await ofType(owner(), 'lab.new')).toHaveLength(1);
      expect(await ofType(staff(seller.token), 'lab.new')).toEqual([]);

      await http()
        .post(`/api/lab-orders/${orderId}/status`)
        .set(staff(lab.token))
        .send({ status: 'ready' })
        .expect(201);
      for (const session of [owner(), staff(seller.token)]) {
        const [ready] = await ofType(session, 'lab.ready');
        expect(ready).toMatchObject({ refType: 'lab_order', refId: orderId });
      }
      expect(await ofType(staff(lab.token), 'lab.ready')).toEqual([]);
      expect(await ofType(staff(cashier.token), 'lab.ready')).toEqual([]);
    });
  });

  describe('cuentas nuevas', () => {
    it('pedir unirse con el código avisa solo al dueño; una óptica nueva avisa al administrador', async () => {
      const info = await http().get('/api/optica').set(owner()).expect(200);
      await http()
        .post('/api/auth/register')
        .send({
          mode: 'join_optica',
          name: 'Nuevo Vendedor',
          email: 'nuevo@campana.mx',
          password: PASSWORD,
          opticaCode: info.body.joinCode,
          branchId: optica.branchId,
          acceptTerms: true,
        })
        .expect(201);
      await http()
        .post('/api/auth/verify-email')
        .send({ email: 'nuevo@campana.mx', code: SIMULATED_CODE })
        .expect(200);
      const [request] = await ofType(owner(), 'staff.join_request');
      expect(request.body).toContain('Nuevo Vendedor');
      expect(request).toMatchObject({ refType: 'staff' });
      expect(await ofType(staff(seller.token), 'staff.join_request')).toEqual(
        [],
      );

      await registerOptica(app, 'Óptica Recién Llegada', 'nueva@llegada.mx');
      const [created] = await ofType(admin, 'optica.new');
      expect(created).toMatchObject({ refType: 'optica' });
      expect(created.body).toContain('Óptica Recién Llegada');
      expect(await ofType(owner(), 'optica.new')).toEqual([]);
    });
  });

  describe('rutas', () => {
    it('lista paginada, conteo, marcar leída y leer todo, solo las propias', async () => {
      await http().get('/api/notifications').expect(401);
      const all = await inbox(ana.headers);
      expect(all.length).toBeGreaterThan(2);
      const times = all.map((item) => item.id);
      expect([...times].sort((a, b) => b - a)).toEqual(times);

      const page = await http()
        .get('/api/notifications?limit=2&page=2')
        .set(ana.headers)
        .expect(200);
      expect(page.body).toMatchObject({ page: 2, limit: 2 });
      expect(page.body.total).toBe(all.length);
      expect(page.body.items).toHaveLength(2);

      const before = await unread(ana.headers);
      const onlyUnread = (
        await http()
          .get('/api/notifications?unread=true&limit=100')
          .set(ana.headers)
          .expect(200)
      ).body.items as Item[];
      expect(onlyUnread).toHaveLength(before);
      expect(onlyUnread.every((item) => item.readAt === null)).toBe(true);

      const target = onlyUnread[0];
      await http()
        .post(`/api/notifications/${target.id}/read`)
        .set(beto.headers)
        .expect(404);
      await http()
        .post(`/api/notifications/${target.id}/read`)
        .set(bearer(rival.token))
        .expect(404);
      const read = await http()
        .post(`/api/notifications/${target.id}/read`)
        .set(ana.headers)
        .expect(200);
      expect(read.body).toMatchObject({ id: target.id, unread: before - 1 });
      expect(await unread(ana.headers)).toBe(before - 1);
      await http()
        .post(`/api/notifications/${target.id}/read`)
        .set(ana.headers)
        .expect(200);
      expect(await unread(ana.headers)).toBe(before - 1);

      const betoBefore = await unread(beto.headers);
      const cleared = await http()
        .post('/api/notifications/read-all')
        .set(ana.headers)
        .expect(200);
      expect(cleared.body).toEqual({ unread: 0 });
      expect(await unread(ana.headers)).toBe(0);
      expect(await unread(beto.headers)).toBe(betoBefore);
      await http()
        .get('/api/notifications?limit=500')
        .set(ana.headers)
        .expect(400);
    });

    it('borra solo las leídas de más de 90 días', async () => {
      const mine = repo(app, UserNotification);
      const old = await mine.save(
        mine.create({
          userId: beto.userId,
          opticaId: null,
          type: 'viejo',
          title: 'Viejo leído',
          body: 'x',
          readAt: new Date(Date.now() - 100 * 86_400_000),
        }),
      );
      const oldUnread = await mine.save(
        mine.create({
          userId: beto.userId,
          opticaId: null,
          type: 'viejo',
          title: 'Viejo sin leer',
          body: 'x',
          readAt: null,
        }),
      );
      await mine.update(oldUnread.id, {
        createdAt: new Date(Date.now() - 200 * 86_400_000),
      });
      await app.get(InboxService).purgeOld();
      expect(await mine.existsBy({ id: old.id })).toBe(false);
      expect(await mine.existsBy({ id: oldUnread.id })).toBe(true);
    });
  });

  describe('en vivo', () => {
    it('notification.created y notification.count llegan por WebSocket y se sincronizan al leer', async () => {
      const owner$: TestSocket = await connectRealtime(app, owner());
      const other$: TestSocket = await connectRealtime(
        app,
        bearer(rival.token),
      );
      const customer$: TestSocket = await connectRealtime(app, beto.headers);
      try {
        const before = await unread(owner());
        const mine = await reserve(beto);
        const created = await owner$.waitFor(
          'notification.created',
          (data: { notification: Item }) => data.notification.refId === mine.id,
        );
        expect(created.notification).toMatchObject({
          type: 'reservation.new',
          refType: 'reservation',
          refId: mine.id,
          readAt: null,
        });
        expect(
          await owner$.waitFor(
            'notification.count',
            (data: { unread: number }) => data.unread === before + 1,
          ),
        ).toEqual({ unread: before + 1 });
        await other$.expectNone('notification.created');
        await other$.expectNone('notification.count');
        await customer$.expectNone('notification.created');

        await http()
          .post(`/api/notifications/${created.notification.id}/read`)
          .set(owner())
          .expect(200);
        expect(
          await owner$.waitFor(
            'notification.count',
            (data: { unread: number }) => data.unread === before,
          ),
        ).toEqual({ unread: before });
        await http()
          .post('/api/notifications/read-all')
          .set(owner())
          .expect(200);
        expect(
          await owner$.waitFor(
            'notification.count',
            (data: { unread: number }) => data.unread === 0,
          ),
        ).toEqual({ unread: 0 });
      } finally {
        owner$.close();
        other$.close();
        customer$.close();
      }
    });
  });
});
