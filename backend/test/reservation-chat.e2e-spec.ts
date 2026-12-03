import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { FollowUp } from '../src/crm/follow-up.entity';
import { ReservationMessage } from '../src/portal/reservation-message.entity';
import { Reservation } from '../src/portal/reservation.entity';
import {
  addStaff,
  bearer,
  captureMail,
  createTestApp,
  mailsTo,
  registerCustomer,
  registerOptica,
  repo,
  TestCustomer,
  TestOptica,
  UserRole,
} from './helpers';

const DAY = 24 * 3_600_000;

interface ChatItem {
  id: number;
  sender: string;
  senderName: string;
  readAt: string | null;
}

describe('Chat del apartado (e2e)', () => {
  let app: INestApplication<App>;
  let outbox: { to: string; subject: string; text: string }[];
  let optica: TestOptica;
  let rival: TestOptica;
  let seller: { token: string };
  let cashier: { token: string };
  let ana: TestCustomer;
  let beto: TestCustomer;
  let code: string;
  let reservationId: number;
  const http = () => request(app.getHttpServer());

  const reserve = async (customer: TestCustomer, name: string) => {
    const product = await http()
      .post('/api/products')
      .set(bearer(optica.token))
      .send({
        kind: 'frame',
        name,
        price: 1000,
        published: true,
        initialStock: { branchId: optica.branchId, quantity: 5 },
      })
      .expect(201);
    const res = await http()
      .post('/api/portal/reservations')
      .set(customer.headers)
      .send({
        productId: product.body.id,
        branchId: optica.branchId,
        acceptPrivacy: true,
      })
      .expect(201);
    const entity = await repo(app, Reservation).findOneByOrFail({
      code: res.body.code,
    });
    return { code: entity.code, id: entity.id };
  };

  const customerPost = (who: TestCustomer, to: string, body: unknown) =>
    http()
      .post(`/api/portal/reservations/${to}/messages`)
      .set(who.headers)
      .send({ body });
  const customerGet = (who: TestCustomer, to: string, query = '') =>
    http()
      .get(`/api/portal/reservations/${to}/messages${query}`)
      .set(who.headers);
  const staffPost = (token: string, id: number, body: unknown) =>
    http()
      .post(`/api/reservations/${id}/messages`)
      .set(bearer(token))
      .send({ body });
  const staffGet = (token: string, id: number, query = '') =>
    http().get(`/api/reservations/${id}/messages${query}`).set(bearer(token));

  beforeAll(async () => {
    app = await createTestApp();
    outbox = captureMail(app);
    optica = await registerOptica(app, 'Óptica Chat', 'dueno@chat.mx');
    rival = await registerOptica(app, 'Óptica Rival Chat', 'rival@chat.mx');
    seller = await addStaff(app, optica, 'vende@chat.mx', UserRole.Seller);
    cashier = await addStaff(app, optica, 'caja@chat.mx', UserRole.Cashier);
    await http()
      .patch('/api/optica')
      .set(bearer(optica.token))
      .send({ published: true })
      .expect(200);
    ana = await registerCustomer(app, 'Ana Chat', 'ana@chat.mx', '3310000001');
    beto = await registerCustomer(
      app,
      'Beto Chat',
      'beto@chat.mx',
      '3310000002',
    );
    ({ code, id: reservationId } = await reserve(ana, 'Chat 1'));
  });

  afterAll(() => app.close());

  it('el cliente escribe y la óptica lo ve como no leído', async () => {
    const sent = await customerPost(
      ana,
      code,
      '  Hola, ¿sigue disponible?  ',
    ).expect(201);
    expect(sent.body).toMatchObject({
      sender: 'customer',
      senderName: 'Ana Chat',
      body: 'Hola, ¿sigue disponible?',
      readAt: null,
    });
    await customerPost(ana, code, '').expect(400);
    await customerPost(ana, code, '   ').expect(400);
    await customerPost(ana, code, 'x'.repeat(1001)).expect(400);
    await customerPost(ana, code, 'x'.repeat(1000)).expect(201);
    await http()
      .post(`/api/portal/reservations/${code}/messages`)
      .set(ana.headers)
      .send({})
      .expect(400);

    const inbox = await http()
      .get(`/api/reservations?q=${code}`)
      .set(bearer(cashier.token))
      .expect(200);
    expect(inbox.body.items[0]).toMatchObject({
      unreadMessages: 2,
      lastMessage: { sender: 'customer' },
    });
    expect(inbox.body.items[0].lastMessage.body).toHaveLength(120);
    const summary = await http()
      .get('/api/reservations/summary')
      .set(bearer(seller.token))
      .expect(200);
    expect(summary.body.unreadMessages).toBe(2);
    const detail = await http()
      .get(`/api/reservations/${reservationId}`)
      .set(bearer(seller.token))
      .expect(200);
    expect(detail.body.unreadMessages).toBe(2);
  });

  it('todo el personal lee y marca como leído; solo dueño y vendedor escriben', async () => {
    const read = await staffGet(cashier.token, reservationId).expect(200);
    expect(read.body).toHaveLength(2);
    expect(read.body[0]).toMatchObject({
      sender: 'customer',
      senderName: 'Ana Chat',
      body: 'Hola, ¿sigue disponible?',
    });
    const refreshed = await staffGet(seller.token, reservationId).expect(200);
    expect((refreshed.body as ChatItem[]).every((item) => item.readAt)).toBe(
      true,
    );
    const summary = await http()
      .get('/api/reservations/summary')
      .set(bearer(seller.token))
      .expect(200);
    expect(summary.body.unreadMessages).toBe(0);

    await staffPost(cashier.token, reservationId, 'No debería').expect(403);
    const reply = await staffPost(
      seller.token,
      reservationId,
      'Sí, aquí te lo guardamos',
    ).expect(201);
    expect(reply.body).toMatchObject({
      sender: 'optica',
      senderName: 'Personal seller',
      readAt: null,
    });
    await staffPost(optica.token, reservationId, 'Te esperamos').expect(201);
    await staffPost(seller.token, reservationId, '').expect(400);
  });

  it('el cliente ve lo no leído, lee con after y marca lo de la óptica', async () => {
    const list = await http()
      .get('/api/portal/reservations')
      .set(ana.headers)
      .expect(200);
    expect(list.body[0]).toMatchObject({
      code,
      unreadMessages: 2,
      lastMessage: { sender: 'optica', body: 'Te esperamos' },
    });

    const all = await customerGet(ana, code).expect(200);
    const chat = all.body as ChatItem[];
    expect(chat.map((item) => item.sender)).toEqual([
      'customer',
      'customer',
      'optica',
      'optica',
    ]);
    expect(chat[2].senderName).toBe('Óptica Chat');
    expect(chat[2].readAt).not.toBeNull();
    const afterRead = await http()
      .get('/api/portal/reservations')
      .set(ana.headers)
      .expect(200);
    expect(afterRead.body[0].unreadMessages).toBe(0);

    const ids = chat.map((item) => item.id);
    const tail = await customerGet(ana, code, `?after=${ids[1]}`).expect(200);
    expect((tail.body as ChatItem[]).map((item) => item.id)).toEqual(
      ids.slice(2),
    );
    const none = await customerGet(ana, code, `?after=${ids[3]}`).expect(200);
    expect(none.body).toEqual([]);
    await customerGet(ana, code, '?after=abc').expect(400);

    await customerPost(ana, code, 'Gracias').expect(201);
    const fresh = await staffGet(
      seller.token,
      reservationId,
      `?after=${ids[3]}`,
    ).expect(200);
    expect(fresh.body).toHaveLength(1);
    expect(fresh.body[0].body).toBe('Gracias');
    const customerSide = await repo(app, ReservationMessage).findBy({
      reservationId,
      sender: 'customer',
    });
    expect(customerSide.every((item) => item.readAt)).toBe(true);
  });

  it('manda un solo correo al cliente mientras tenga mensajes sin leer', async () => {
    const mails = (atLeast: number) =>
      mailsTo(outbox, 'ana@chat.mx', 'te escribió', atLeast);
    await customerGet(ana, code, '').expect(200);
    const before = (await mails(0)).length;

    await staffPost(seller.token, reservationId, 'Otro mensaje').expect(201);
    const first = await mails(before + 1);
    expect(first).toHaveLength(before + 1);
    expect(first[before].text).toContain(code);

    await staffPost(seller.token, reservationId, 'Uno más').expect(201);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await mails(0)).toHaveLength(before + 1);

    await customerGet(ana, code, '').expect(200);
    await staffPost(seller.token, reservationId, 'Ya lo leíste').expect(201);
    expect(await mails(before + 2)).toHaveLength(before + 2);
  });

  it('el primer mensaje del cliente le llega por correo al personal', async () => {
    const mails = await mailsTo(outbox, 'vende@chat.mx', 'Mensaje nuevo');
    expect(mails.length).toBeGreaterThan(0);
    expect(mails[0].text).toContain('Ana Chat');
  });

  it('un mensaje del cliente reabre el seguimiento del apartado', async () => {
    const pending = () =>
      repo(app, FollowUp).countBy({
        refType: 'reservation',
        refId: reservationId,
        status: 'pending',
      });
    expect(await pending()).toBe(1);
    await repo(app, FollowUp).update(
      { refType: 'reservation', refId: reservationId },
      { status: 'done' },
    );
    expect(await pending()).toBe(0);
    await customerPost(ana, code, '¿Alguien me atiende?').expect(201);
    expect(await pending()).toBe(1);
    await customerPost(ana, code, 'Otra vez').expect(201);
    expect(await pending()).toBe(1);
  });

  it('otro cliente, otra óptica y quien no tiene sesión no ven el chat', async () => {
    await customerGet(beto, code).expect(404);
    await customerPost(beto, code, 'Intruso').expect(404);
    await staffGet(rival.token, reservationId).expect(404);
    await staffPost(rival.token, reservationId, 'Intruso').expect(404);
    await http().get(`/api/portal/reservations/${code}/messages`).expect(401);
    await http().get(`/api/reservations/${reservationId}/messages`).expect(401);
    await staffGet(seller.token, 999_999).expect(404);
    await customerGet(ana, 'AP-NOEXISTE').expect(404);
    const betoList = await http()
      .get('/api/portal/reservations')
      .set(beto.headers)
      .expect(200);
    expect(betoList.body).toEqual([]);

    const branchSeller = await addStaff(
      app,
      optica,
      'sucursal@chat.mx',
      UserRole.Seller,
      (
        await http()
          .post('/api/branches')
          .set(bearer(optica.token))
          .send({ name: 'Otra sucursal', state: 'JAL', city: 'Zapopan' })
          .expect(201)
      ).body.id,
    );
    await staffGet(branchSeller.token, reservationId).expect(404);
    await staffPost(
      branchSeller.token,
      reservationId,
      'No es mi sucursal',
    ).expect(404);
  });

  it('se escribe hasta 7 días después de resolverse y se lee siempre', async () => {
    const { code: closedCode, id } = await reserve(beto, 'Chat 2');
    await http()
      .post(`/api/reservations/${id}/reject`)
      .set(bearer(seller.token))
      .send({ reason: 'Se dañó la pieza' })
      .expect(200);
    await customerPost(beto, closedCode, '¿Qué pasó?').expect(201);
    await staffPost(seller.token, id, 'Perdón, se dañó').expect(201);

    await repo(app, Reservation).update(id, {
      resolvedAt: new Date(Date.now() - 6 * DAY),
    });
    await customerPost(beto, closedCode, 'Aún puedo escribir').expect(201);

    await repo(app, Reservation).update(id, {
      resolvedAt: new Date(Date.now() - 8 * DAY),
    });
    const closedForCustomer = await customerPost(
      beto,
      closedCode,
      'Tarde',
    ).expect(409);
    expect(closedForCustomer.body.code).toBe('CHAT_CLOSED');
    const closedForStaff = await staffPost(seller.token, id, 'Tarde').expect(
      409,
    );
    expect(closedForStaff.body.code).toBe('CHAT_CLOSED');
    const history = await customerGet(beto, closedCode).expect(200);
    expect(history.body).toHaveLength(3);
    await staffGet(seller.token, id).expect(200);
  });

  it('un apartado vencido que el barrido no ha cerrado también se cierra a los 7 días', async () => {
    const { code: staleCode, id } = await reserve(beto, 'Chat 3');
    await repo(app, Reservation).update(id, {
      expiresAt: new Date(Date.now() - 2 * DAY),
    });
    await customerPost(beto, staleCode, 'Aún en gracia').expect(201);
    await repo(app, Reservation).update(id, {
      expiresAt: new Date(Date.now() - 9 * DAY),
    });
    const res = await customerPost(beto, staleCode, 'Muy tarde').expect(409);
    expect(res.body.code).toBe('CHAT_CLOSED');
  });

  it('borrar el apartado borra su chat', async () => {
    const { id } = await reserve(beto, 'Chat 4');
    await staffPost(seller.token, id, 'Un mensaje').expect(201);
    expect(
      await repo(app, ReservationMessage).countBy({ reservationId: id }),
    ).toBe(1);
    await repo(app, Reservation).delete(id);
    expect(
      await repo(app, ReservationMessage).countBy({ reservationId: id }),
    ).toBe(0);
  });
});
