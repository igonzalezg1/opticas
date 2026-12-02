import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomUUID } from 'node:crypto';
import { Client } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types';
import WebSocket from 'ws';
import { DataSource } from 'typeorm';
import { RealtimeService } from '../src/realtime/realtime.service';
import { Reservation } from '../src/portal/reservation.entity';
import {
  addStaff,
  bearer,
  connectRealtime,
  createAdminSession,
  createTestApp,
  listen,
  openRealtime,
  PASSWORD,
  registerCustomer,
  registerOptica,
  repo,
  requestTicket,
  TestCustomer,
  TestOptica,
  TestSocket,
  UserRole,
  uploadTestFile,
} from './helpers';
import { SIMULATED_CODE } from '../src/common/simulated';

const rx = {
  od: { sphere: -1.5, cylinder: -0.5, axis: 90, add: null },
  os: { sphere: -1.25, cylinder: null, axis: null, add: null },
};

describe('Tiempo real (e2e)', () => {
  let app: INestApplication<App>;
  let optica: TestOptica;
  let rival: TestOptica;
  let northBranchId: number;
  let seller: { token: string; id: number };
  let mainSeller: { token: string; id: number };
  let northSeller: { token: string; id: number };
  let ana: TestCustomer;
  let beto: TestCustomer;
  let admin: Record<string, string>;
  let productId: number;
  const sockets: TestSocket[] = [];
  const http = () => request(app.getHttpServer());

  const open = async (session: Record<string, string>) => {
    const socket = await connectRealtime(app, session);
    sockets.push(socket);
    return socket;
  };

  const reserve = async (customer: TestCustomer, branchId: number) => {
    const res = await http()
      .post('/api/portal/reservations')
      .set(customer.headers)
      .send({ productId, branchId, acceptPrivacy: true })
      .expect(201);
    return repo(app, Reservation).findOneByOrFail({ code: res.body.code });
  };

  beforeAll(async () => {
    process.env.REALTIME_HEARTBEAT_MS = '300';
    app = await createTestApp();
    await listen(app);
    optica = await registerOptica(app, 'Óptica Vivo', 'dueno@vivo.mx');
    rival = await registerOptica(app, 'Óptica Rival Vivo', 'rival@vivo.mx');
    await http()
      .post('/api/billing/subscribe')
      .set(bearer(optica.token))
      .send({ plan: 'optica', interval: 'month', tokenId: 'tok_test_4242' })
      .expect(200);
    const branch = await http()
      .post('/api/branches')
      .set(bearer(optica.token))
      .send({ name: 'Norte' })
      .expect(201);
    northBranchId = branch.body.id as number;
    seller = await addStaff(app, optica, 'vende@vivo.mx', UserRole.Seller);
    mainSeller = await addStaff(
      app,
      optica,
      'centro@vivo.mx',
      UserRole.Seller,
      optica.branchId,
    );
    northSeller = await addStaff(
      app,
      optica,
      'norte@vivo.mx',
      UserRole.Seller,
      northBranchId,
    );
    await http()
      .patch('/api/optica')
      .set(bearer(optica.token))
      .send({ published: true, maxActiveReservations: 10 })
      .expect(200);
    const product = await http()
      .post('/api/products')
      .set(bearer(optica.token))
      .send({
        kind: 'frame',
        name: 'Armazón vivo',
        price: 900,
        published: true,
        initialStock: { branchId: optica.branchId, quantity: 20 },
      })
      .expect(201);
    productId = product.body.id as number;
    ana = await registerCustomer(app, 'Ana Vivo', 'ana@vivo.mx', '3330000001');
    beto = await registerCustomer(
      app,
      'Beto Vivo',
      'beto@vivo.mx',
      '3330000002',
    );
    admin = await createAdminSession(app, 'admin@vivo.mx');
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.close();
  });

  afterAll(async () => {
    delete process.env.REALTIME_HEARTBEAT_MS;
    await app.close();
  });

  describe('boleto y conexión', () => {
    it('cualquier usuario con sesión pide un boleto de 60 s; sin sesión no', async () => {
      await http().post('/api/realtime/ticket').expect(401);
      for (const session of [
        bearer(optica.token),
        ana.headers,
        admin,
      ] as Record<string, string>[]) {
        const res = await http()
          .post('/api/realtime/ticket')
          .set(session)
          .expect(200);
        expect(res.body.expiresIn).toBe(60);
        expect(typeof res.body.ticket).toBe('string');
      }
    });

    it('el servidor manda ready y responde ping con pong', async () => {
      const socket = await open(bearer(optica.token));
      socket.send({ type: 'ping' });
      await socket.waitFor('pong');
    });

    it('un boleto no sirve como sesión HTTP ni una sesión como boleto', async () => {
      const ticket = await requestTicket(app, bearer(optica.token));
      await http().get('/api/notifications').set(bearer(ticket)).expect(401);
      await http().get('/api/branches').set(bearer(ticket)).expect(401);
      const withSession = await openRealtime(app, optica.token);
      sockets.push(withSession);
      expect((await withSession.waitForClose()).code).toBe(4401);
    });

    it('rechaza boletos inválidos, vencidos, firmados con la llave de sesión y reusados', async () => {
      for (const ticket of ['', 'basura.basura.basura']) {
        const socket = await openRealtime(app, ticket);
        expect((await socket.waitForClose()).code).toBe(4401);
      }

      const jwt = app.get(JwtService);
      const secret = createHmac('sha256', process.env.JWT_SECRET as string)
        .update('nitido:realtime-ticket')
        .digest('hex');
      const claims = {
        sub: optica.userId,
        ver: 0,
        purpose: 'realtime',
        jti: randomUUID(),
      };
      const expired = jwt.sign(
        { ...claims, exp: Math.floor(Date.now() / 1000) - 10 },
        { secret },
      );
      expect(
        (await (await openRealtime(app, expired)).waitForClose()).code,
      ).toBe(4401);
      const wrongKey = jwt.sign(
        { ...claims, jti: randomUUID() },
        { secret: process.env.JWT_SECRET as string, expiresIn: 60 },
      );
      expect(
        (await (await openRealtime(app, wrongKey)).waitForClose()).code,
      ).toBe(4401);

      const ticket = await requestTicket(app, bearer(optica.token));
      const first = await openRealtime(app, ticket);
      sockets.push(first);
      await first.waitFor('ready');
      const second = await openRealtime(app, ticket);
      expect((await second.waitForClose()).code).toBe(4401);
    });

    it('desactivar al usuario o cambiar su contraseña impide conectarse', async () => {
      const temp = await addStaff(app, optica, 'temp@vivo.mx', UserRole.Seller);
      const beforeDeactivation = await requestTicket(app, bearer(temp.token));
      await http()
        .patch(`/api/optica/staff/${temp.id}`)
        .set(bearer(optica.token))
        .send({ active: false })
        .expect(200);
      expect(
        (await (await openRealtime(app, beforeDeactivation)).waitForClose())
          .code,
      ).toBe(4401);

      const other = await addStaff(
        app,
        optica,
        'otro@vivo.mx',
        UserRole.Seller,
      );
      const beforeReset = await requestTicket(app, bearer(other.token));
      await http()
        .post('/api/auth/forgot-password')
        .send({ email: 'otro@vivo.mx' })
        .expect(204);
      await http()
        .post('/api/auth/reset-password')
        .send({
          email: 'otro@vivo.mx',
          code: SIMULATED_CODE,
          password: `${PASSWORD}-nueva`,
        })
        .expect(204);
      expect(
        (await (await openRealtime(app, beforeReset)).waitForClose()).code,
      ).toBe(4401);
    });

    it('un socket abierto se cierra cuando desactivan a su usuario', async () => {
      const temp = await addStaff(
        app,
        optica,
        'abierto@vivo.mx',
        UserRole.Seller,
      );
      const socket = await open(bearer(temp.token));
      await http()
        .patch(`/api/optica/staff/${temp.id}`)
        .set(bearer(optica.token))
        .send({ active: false })
        .expect(200);
      expect((await socket.waitForClose()).code).toBe(4401);
    });

    it('limita las conexiones por usuario cerrando la más antigua', async () => {
      const session = bearer(mainSeller.token);
      const opened: TestSocket[] = [];
      for (let index = 0; index < 5; index += 1) {
        opened.push(await open(session));
      }
      const sixth = await open(session);
      expect((await opened[0].waitForClose()).code).toBe(4409);
      expect(opened[1].closedWith).toBeNull();
      expect(sixth.closedWith).toBeNull();
    });

    it('cierra al que no contesta los latidos', async () => {
      const ticket = await requestTicket(app, bearer(seller.token));
      const port = await listen(app);
      const mute = new WebSocket(
        `ws://127.0.0.1:${port}/api/realtime?ticket=${ticket}`,
        { autoPong: false },
      );
      const socket = new TestSocket(mute);
      sockets.push(socket);
      await socket.waitFor('ready');
      const closed = await socket.waitForClose(5000);
      expect(closed.code).toBe(1006);
    });
  });

  describe('chat y apartados', () => {
    let reservation: Reservation;
    let owner: TestSocket;
    let centro: TestSocket;
    let norte: TestSocket;
    let customer: TestSocket;
    let otherCustomer: TestSocket;
    let outsider: TestSocket;

    beforeEach(async () => {
      owner = await open(bearer(optica.token));
      centro = await open(bearer(mainSeller.token));
      norte = await open(bearer(northSeller.token));
      customer = await open(ana.headers);
      otherCustomer = await open(beto.headers);
      outsider = await open(bearer(rival.token));
    });

    const expectNoLeak = async (type: string) => {
      await otherCustomer.expectNone(type);
      await outsider.expectNone(type);
    };

    it('crear y confirmar un apartado avisa al cliente y al personal de su sucursal', async () => {
      reservation = await reserve(ana, optica.branchId);
      const match = (data: { reservationId: number }) =>
        data.reservationId === reservation.id;
      for (const socket of [owner, centro, customer]) {
        expect(await socket.waitFor('reservation.updated', match)).toEqual({
          reservationId: reservation.id,
          code: reservation.code,
          status: 'pending',
          branchId: optica.branchId,
        });
      }
      await norte.expectNone('reservation.updated', match);
      await expectNoLeak('reservation.updated');

      await http()
        .post(`/api/reservations/${reservation.id}/confirm`)
        .set(bearer(seller.token))
        .expect(200);
      for (const socket of [owner, customer]) {
        const data = await socket.waitFor(
          'reservation.updated',
          (item: { status: string }) => item.status === 'confirmed',
        );
        expect(data.code).toBe(reservation.code);
      }
      await expectNoLeak('reservation.updated');
    });

    it('el mensaje del cliente llega al personal y el de la óptica, al cliente', async () => {
      reservation = await reserve(ana, optica.branchId);
      const fromCustomer = await http()
        .post(`/api/portal/reservations/${reservation.code}/messages`)
        .set(ana.headers)
        .send({ body: 'Hola, ¿sigue disponible?' })
        .expect(201);
      const match = (data: { reservationId: number }) =>
        data.reservationId === reservation.id;
      for (const socket of [owner, centro]) {
        const data = await socket.waitFor('chat.message', match);
        expect(data).toMatchObject({
          reservationId: reservation.id,
          code: reservation.code,
          message: {
            id: fromCustomer.body.id,
            sender: 'customer',
            senderName: 'Ana Vivo',
            body: 'Hola, ¿sigue disponible?',
          },
        });
      }
      await customer.waitFor('chat.message', match);
      await norte.expectNone('chat.message', match);
      await expectNoLeak('chat.message');

      const fromStaff = await http()
        .post(`/api/reservations/${reservation.id}/messages`)
        .set(bearer(seller.token))
        .send({ body: 'Sí, aquí lo tenemos.' })
        .expect(201);
      const forCustomer = await customer.waitFor('chat.message', match);
      expect(forCustomer.message).toMatchObject({
        id: fromStaff.body.id,
        sender: 'optica',
        senderName: 'Óptica Vivo',
        body: 'Sí, aquí lo tenemos.',
      });
      const forStaff = await owner.waitFor('chat.message', match);
      expect(forStaff.message.senderName).toBe('Personal seller');
      await expectNoLeak('chat.message');
    });

    it('leer el chat avisa a la otra parte hasta qué mensaje se leyó', async () => {
      reservation = await reserve(ana, optica.branchId);
      const sent = await http()
        .post(`/api/portal/reservations/${reservation.code}/messages`)
        .set(ana.headers)
        .send({ body: 'Buen día' })
        .expect(201);
      await http()
        .get(`/api/reservations/${reservation.id}/messages`)
        .set(bearer(seller.token))
        .expect(200);
      expect(
        await customer.waitFor(
          'chat.read',
          (data: { reservationId: number }) =>
            data.reservationId === reservation.id,
        ),
      ).toEqual({
        reservationId: reservation.id,
        code: reservation.code,
        reader: 'optica',
        upToId: sent.body.id,
      });

      const reply = await http()
        .post(`/api/reservations/${reservation.id}/messages`)
        .set(bearer(seller.token))
        .send({ body: 'Respondemos' })
        .expect(201);
      await http()
        .get(`/api/portal/reservations/${reservation.code}/messages`)
        .set(ana.headers)
        .expect(200);
      expect(
        await owner.waitFor(
          'chat.read',
          (data: { reader: string }) => data.reader === 'customer',
        ),
      ).toMatchObject({ upToId: reply.body.id });
      await expectNoLeak('chat.read');
    });

    it('la cita para recoger avisa como cita y como apartado', async () => {
      reservation = await reserve(ana, optica.branchId);
      const day = new Date(Date.now() + 2 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const slots = await http()
        .get(
          `/api/portal/reservations/${reservation.code}/availability?date=${day}`,
        )
        .set(ana.headers)
        .expect(200);
      const startsAt = slots.body.slots[0]?.startsAt as string | undefined;
      if (!startsAt) return;
      await http()
        .post(`/api/portal/reservations/${reservation.code}/appointment`)
        .set(ana.headers)
        .send({ startsAt })
        .expect(201);
      const appointment = await owner.waitFor('appointment.updated');
      expect(appointment).toMatchObject({
        branchId: optica.branchId,
        status: 'scheduled',
      });
      await customer.waitFor(
        'reservation.updated',
        (data: { reservationId: number }) =>
          data.reservationId === reservation.id,
      );
      await expectNoLeak('appointment.updated');
    });
  });

  describe('eventos del personal', () => {
    let owner: TestSocket;
    let norte: TestSocket;
    let outsider: TestSocket;
    let customer: TestSocket;

    beforeEach(async () => {
      owner = await open(bearer(optica.token));
      norte = await open(bearer(northSeller.token));
      outsider = await open(bearer(rival.token));
      customer = await open(ana.headers);
    });

    it('lead.created llega al personal; el personal de otra sucursal solo ve lo suyo', async () => {
      await http()
        .post('/api/public/leads')
        .send({
          opticaSlug: optica.slug,
          branchId: optica.branchId,
          name: 'Luis Contacto',
          phone: '3331112233',
          acceptPrivacy: true,
        })
        .expect(201);
      const data = await owner.waitFor('lead.created');
      expect(data).toMatchObject({ branchId: optica.branchId });
      expect(typeof data.leadId).toBe('number');
      await norte.expectNone('lead.created');
      await outsider.expectNone('lead.created');
      await customer.expectNone('lead.created');
    });

    it('stock.updated avisa lo disponible de la sucursal', async () => {
      await http()
        .post('/api/inventory/exits')
        .set(bearer(optica.token))
        .send({
          productId,
          branchId: optica.branchId,
          quantity: 1,
          note: 'Merma de prueba',
        })
        .expect(201);
      const data = await owner.waitFor(
        'stock.updated',
        (item: { productId: number }) => item.productId === productId,
      );
      expect(data.branchId).toBe(optica.branchId);
      expect(typeof data.available).toBe('number');
      await norte.expectNone('stock.updated');
      await outsider.expectNone('stock.updated');
    });

    it('sale.updated y lab.updated avisan la venta y su orden', async () => {
      const fileId = await uploadTestFile(app, optica.token);
      const sale = await http()
        .post('/api/sales')
        .set(bearer(seller.token))
        .send({
          status: 'sale',
          branchId: optica.branchId,
          prescription: rx,
          prescriptionFileId: fileId,
          items: [{ productId, quantity: 1 }],
          labOrder: {},
        })
        .expect(201);
      expect(await owner.waitFor('sale.updated')).toMatchObject({
        saleId: sale.body.id,
        branchId: optica.branchId,
        status: 'open',
      });
      expect(await owner.waitFor('lab.updated')).toMatchObject({
        labOrderId: sale.body.labOrders[0].id,
        saleId: sale.body.id,
        status: 'ordered',
      });
      await norte.expectNone('sale.updated');
      await norte.expectNone('lab.updated');
      await outsider.expectNone('sale.updated');
      await customer.expectNone('sale.updated');
    });
  });

  describe('bus entre instancias y confirmación', () => {
    it('un evento publicado desde otra conexión de PostgreSQL llega a los sockets', async () => {
      const owner = await open(bearer(optica.token));
      const outsider = await open(bearer(rival.token));
      const source = app.get(DataSource).options as {
        host: string;
        port: number;
        username: string;
        password: string;
        database: string;
      };
      const other = new Client({
        host: source.host,
        port: source.port,
        user: source.username,
        password: source.password,
        database: source.database,
      });
      await other.connect();
      await other.query('SELECT pg_notify($1, $2)', [
        'nitido_realtime',
        JSON.stringify({
          type: 'lead.created',
          data: { leadId: 99, branchId: null },
          audience: [{ kind: 'optica', opticaId: optica.opticaId }],
        }),
      ]);
      await other.end();
      expect(await owner.waitFor('lead.created')).toEqual({
        leadId: 99,
        branchId: null,
      });
      await outsider.expectNone('lead.created');
    });

    it('lo que ocurre dentro de una transacción se publica solo si confirma', async () => {
      const owner = await open(bearer(optica.token));
      const realtime = app.get(RealtimeService);
      const data = app.get(DataSource);
      const event = (leadId: number) => ({
        type: 'lead.created' as const,
        data: { leadId, branchId: null },
        audience: { kind: 'optica' as const, opticaId: optica.opticaId },
      });
      await data
        .transaction((manager) => {
          realtime.publish(event(1), manager);
          return Promise.reject(new Error('se revierte'));
        })
        .catch(() => undefined);
      await owner.expectNone('lead.created');
      await data.transaction((manager) => {
        realtime.publish(event(2), manager);
        return Promise.resolve();
      });
      expect(await owner.waitFor('lead.created')).toMatchObject({ leadId: 2 });
    });

    it('el administrador solo recibe lo dirigido a administradores', async () => {
      const adminSocket = await open(admin);
      const owner = await open(bearer(optica.token));
      const realtime = app.get(RealtimeService);
      realtime.publish({
        type: 'notification.count',
        data: { unread: 7 },
        audience: { kind: 'admin' },
      });
      expect(await adminSocket.waitFor('notification.count')).toEqual({
        unread: 7,
      });
      await owner.expectNone('notification.count');
    });
  });
});
