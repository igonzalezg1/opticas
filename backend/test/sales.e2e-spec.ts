import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { FollowUp } from '../src/crm/follow-up.entity';
import { ProspectsService } from '../src/crm/prospects.service';
import { Product } from '../src/inventory/product.entity';
import { Stock } from '../src/inventory/stock.entity';
import { StockService } from '../src/inventory/stock.service';
import { Message } from '../src/notifications/message.entity';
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
  uploadTestFile,
  UserRole,
} from './helpers';

const rx = {
  od: { sphere: -1.5, cylinder: -0.5, axis: 90, add: null },
  os: { sphere: -1.25, cylinder: null, axis: null, add: null },
};

const rows = <T>(value: unknown) => value as T[];

describe('Ventas y laboratorio (e2e)', () => {
  let app: INestApplication<App>;
  let owner: TestOptica;
  let other: TestOptica;
  let seller: { token: string; id: number };
  let cashier: { token: string; id: number };
  let optometrist: { token: string; id: number };
  let lab: { token: string; id: number };
  let rxFileId: string;
  let frame: Product;
  let lens: Product;
  let patient: Patient;
  const http = () => request(app.getHttpServer());
  const as = (token: string) => bearer(token);

  const stockOf = async (productId: number) =>
    repo(app, Stock).findOneBy({ productId, branchId: owner.branchId });

  const addStock = async (productId: number, quantity: number) => {
    const stock = app.get(StockService);
    await stock.transaction((manager) =>
      stock.add(manager, {
        opticaId: owner.opticaId,
        branchId: owner.branchId,
        productId,
        quantity,
      }),
    );
  };

  const newProduct = (
    opticaId: number,
    values: Partial<Product>,
  ): Promise<Product> =>
    repo(app, Product).save(
      repo(app, Product).create({
        opticaId,
        kind: 'frame',
        name: 'Armazón',
        price: 1000,
        tracksStock: true,
        ...values,
      }),
    );

  const openCash = () =>
    http()
      .post('/api/cash/open')
      .set(as(cashier.token))
      .send({ openingAmount: 500 })
      .expect(201);

  const sell = (token: string, body: object) =>
    http().post('/api/sales').set(as(token)).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    owner = await registerOptica(app, 'Óptica Norte', 'dueno@norte.mx');
    other = await registerOptica(app, 'Óptica Sur', 'dueno@sur.mx');
    await http()
      .post('/api/billing/subscribe')
      .set(as(owner.token))
      .send({ plan: 'optica', interval: 'month', tokenId: 'tok_test_4242' })
      .expect(200);
    seller = await addStaff(app, owner, 's@norte.mx', UserRole.Seller);
    cashier = await addStaff(app, owner, 'c@norte.mx', UserRole.Cashier);
    optometrist = await addStaff(
      app,
      owner,
      'o@norte.mx',
      UserRole.Optometrist,
    );
    lab = await addStaff(app, owner, 'l@norte.mx', UserRole.Lab);
    rxFileId = await uploadTestFile(app, owner.token);
    frame = await newProduct(owner.opticaId, { name: 'Ray-Ban RB3025' });
    lens = await newProduct(owner.opticaId, {
      kind: 'lens',
      name: 'Mica CR-39',
      price: 500,
      tracksStock: false,
    });
    await addStock(frame.id, 10);
    patient = await repo(app, Patient).save(
      repo(app, Patient).create({
        opticaId: owner.opticaId,
        branchId: owner.branchId,
        firstName: 'Ana',
        lastName: 'López',
        phone: '3312345678',
        email: 'ana@ventas.mx',
        isProspect: true,
      }),
    );
  });

  afterAll(() => app.close());

  describe('crear y cobrar', () => {
    it('una cotización no mueve existencias, ni acepta pagos u orden de laboratorio', async () => {
      const before = (await stockOf(frame.id))!.quantity;
      const quote = await sell(seller.token, {
        status: 'quote',
        patientId: patient.id,
        items: [{ productId: frame.id, quantity: 1, discount: 100 }],
      }).expect(201);
      expect(quote.body).toMatchObject({
        status: 'quote',
        folio: 'C-000001',
        total: 900,
        balance: 900,
      });
      expect((await stockOf(frame.id))!.quantity).toBe(before);
      await sell(seller.token, {
        status: 'quote',
        items: [{ productId: frame.id, quantity: 1 }],
        payments: [{ method: 'card', amount: 100 }],
      }).expect(400);
      await sell(seller.token, {
        status: 'quote',
        items: [{ productId: frame.id, quantity: 1 }],
        labOrder: {},
      }).expect(400);
    });

    it('convierte la cotización en venta con folio de venta y baja la existencia', async () => {
      const quote = await sell(seller.token, {
        status: 'quote',
        patientId: patient.id,
        items: [{ productId: frame.id, quantity: 2 }],
      }).expect(201);
      await http()
        .patch(`/api/sales/${quote.body.id}`)
        .set(as(seller.token))
        .send({ items: [{ productId: frame.id, quantity: 1 }], discount: 50 })
        .expect(200)
        .expect((res) => expect(res.body.total).toBe(950));
      const before = (await stockOf(frame.id))!.quantity;
      const sale = await http()
        .post(`/api/sales/${quote.body.id}/convert`)
        .set(as(seller.token))
        .send({ payments: [{ method: 'card', amount: 950, reference: 'A1' }] })
        .expect(201);
      expect(sale.body).toMatchObject({
        status: 'paid',
        paid: 950,
        balance: 0,
      });
      expect(sale.body.folio).toMatch(/^V-\d{6}$/);
      expect((await stockOf(frame.id))!.quantity).toBe(before - 1);
      await http()
        .post(`/api/sales/${quote.body.id}/convert`)
        .set(as(seller.token))
        .send({})
        .expect(409);
      await http()
        .patch(`/api/sales/${quote.body.id}`)
        .set(as(seller.token))
        .send({ discount: 0 })
        .expect(409);
      await http()
        .patch(`/api/sales/${quote.body.id}`)
        .set(as(seller.token))
        .send({ notes: 'Entregar con estuche' })
        .expect(200);
      expect(
        (await repo(app, Patient).findOneByOrFail({ id: patient.id }))
          .isProspect,
      ).toBe(false);
    });

    it('sin existencia responde OUT_OF_STOCK y no deja venta ni folio a medias', async () => {
      const scarce = await newProduct(owner.opticaId, { name: 'Pieza única' });
      await addStock(scarce.id, 1);
      const salesBefore = await repo(app, Sale).countBy({
        opticaId: owner.opticaId,
      });
      const first = await sell(seller.token, {
        status: 'sale',
        items: [{ productId: scarce.id, quantity: 1 }],
      }).expect(201);
      const failed = await sell(seller.token, {
        status: 'sale',
        items: [
          { productId: frame.id, quantity: 1 },
          { productId: scarce.id, quantity: 1 },
        ],
      }).expect(409);
      expect(failed.body.code).toBe('OUT_OF_STOCK');
      expect(await repo(app, Sale).countBy({ opticaId: owner.opticaId })).toBe(
        salesBefore + 1,
      );
      const next = await sell(seller.token, {
        status: 'sale',
        items: [{ productId: frame.id, quantity: 1 }],
      }).expect(201);
      const number = (folio: string) => Number(folio.split('-')[1]);
      expect(number(next.body.folio as string)).toBe(
        number(first.body.folio as string) + 1,
      );
    });

    it('el vendedor da descuento pero no cambia el precio; el dueño sí', async () => {
      await sell(seller.token, {
        status: 'quote',
        items: [{ productId: frame.id, quantity: 1, unitPrice: 10 }],
      }).expect(403);
      const byOwner = await sell(owner.token, {
        status: 'quote',
        items: [{ productId: frame.id, quantity: 1, unitPrice: 800 }],
      }).expect(201);
      expect(byOwner.body.total).toBe(800);
      await sell(seller.token, {
        status: 'quote',
        items: [{ productId: frame.id, quantity: 1, discount: 1001 }],
      }).expect(400);
      await sell(seller.token, {
        status: 'quote',
        items: [{ kind: 'service', description: 'Ajuste' }],
      }).expect(400);
      await sell(seller.token, {
        status: 'quote',
        sellerId: owner.userId,
        items: [
          { kind: 'service', description: 'Ajuste', quantity: 1, unitPrice: 0 },
        ],
      }).expect(403);
      const forSeller = await sell(cashier.token, {
        status: 'quote',
        sellerId: seller.id,
        items: [
          {
            kind: 'service',
            description: 'Ajuste',
            quantity: 1,
            unitPrice: 50,
          },
        ],
      }).expect(201);
      expect(forSeller.body.seller.id).toBe(seller.id);
    });

    it('anticipo, abonos hasta liquidar y anulación de un pago', async () => {
      const sale = await sell(seller.token, {
        status: 'sale',
        patientId: patient.id,
        items: [
          { productId: frame.id, quantity: 1 },
          { productId: lens.id, quantity: 1 },
        ],
        payments: [{ method: 'transfer', amount: 500, reference: 'SPEI1' }],
      }).expect(201);
      expect(sale.body).toMatchObject({
        status: 'open',
        total: 1500,
        paid: 500,
        balance: 1000,
      });
      const path = `/api/sales/${sale.body.id}`;
      const over = await http()
        .post(`${path}/payments`)
        .set(as(seller.token))
        .send({ method: 'card', amount: 1000.01 })
        .expect(400);
      expect(over.body.code).toBe('PAYMENT_EXCEEDS_BALANCE');
      await http()
        .post(`${path}/payments`)
        .set(as(seller.token))
        .send({ method: 'card', amount: 400 })
        .expect(201);
      const paid = await http()
        .post(`${path}/payments`)
        .set(as(seller.token))
        .send({ method: 'msi', amount: 600 })
        .expect(201);
      expect(paid.body).toMatchObject({
        status: 'paid',
        paid: 1500,
        balance: 0,
      });
      expect(paid.body.payments[0].receivedBy.name).toBeTruthy();
      await http()
        .post(`${path}/payments/${paid.body.payments[2].id}/void`)
        .set(as(seller.token))
        .expect(403);
      const reopened = await http()
        .post(`${path}/payments/${paid.body.payments[2].id}/void`)
        .set(as(cashier.token))
        .expect(201);
      expect(reopened.body).toMatchObject({
        status: 'open',
        paid: 900,
        balance: 600,
      });
      await http()
        .post(`${path}/payments/${paid.body.payments[2].id}/void`)
        .set(as(cashier.token))
        .expect(409);
    });

    it('el efectivo exige caja abierta y se liga a ella', async () => {
      const body = {
        status: 'sale',
        items: [{ productId: lens.id, quantity: 1 }],
        payments: [{ method: 'cash', amount: 500 }],
      };
      const closed = await sell(seller.token, body).expect(409);
      expect(closed.body.code).toBe('CASH_CLOSED');
      await openCash();
      const sale = await sell(seller.token, body).expect(201);
      expect(sale.body.payments[0].cashSessionId).toEqual(expect.any(Number));
      const card = await sell(seller.token, {
        ...body,
        payments: [{ method: 'card', amount: 500 }],
      }).expect(201);
      expect(card.body.payments[0].cashSessionId).toBe(
        sale.body.payments[0].cashSessionId,
      );
      await http()
        .post('/api/cash/close')
        .set(as(cashier.token))
        .send({ countedAmount: 1000 })
        .expect(201);
    });

    it('un contacto de lentes de contacto agenda su reposición a 3 meses', async () => {
      const contacts = await newProduct(owner.opticaId, {
        kind: 'contact_lens',
        name: 'Caja de contacto',
        price: 400,
        tracksStock: false,
      });
      const sale = await sell(seller.token, {
        status: 'sale',
        patientId: patient.id,
        items: [{ productId: contacts.id, quantity: 1 }],
      }).expect(201);
      const followUp = await repo(app, FollowUp).findOneByOrFail({
        refType: 'sale',
        refId: sale.body.id,
      });
      expect(followUp).toMatchObject({
        type: 'contact_lens_refill',
        patientId: patient.id,
        status: 'pending',
      });
    });
  });

  describe('apartados del portal', () => {
    const reserve = async (
      quantity = 1,
      status: Reservation['status'] = 'pending',
    ) => {
      const product = await newProduct(owner.opticaId, { name: 'Apartable' });
      await addStock(product.id, 3);
      const stock = app.get(StockService);
      await stock.transaction((manager) =>
        stock.reserve(manager, {
          opticaId: owner.opticaId,
          branchId: owner.branchId,
          productId: product.id,
          quantity,
        }),
      );
      const reservation = await repo(app, Reservation).save(
        repo(app, Reservation).create({
          opticaId: owner.opticaId,
          branchId: owner.branchId,
          productId: product.id,
          quantity,
          code: `AP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
          price: 1000,
          customerName: 'Luis Prado',
          customerPhone: '3398765432',
          status,
          expiresAt: new Date(Date.now() + 3_600_000),
          privacyAcceptedAt: new Date(),
          patientId: patient.id,
        }),
      );
      await app
        .get(ProspectsService)
        .scheduleFollowUp(repo(app, Reservation).manager, {
          opticaId: owner.opticaId,
          patientId: patient.id,
          type: 'reservation',
          dueOn: '2030-01-01',
          refType: 'reservation',
          refId: reservation.id,
        });
      return { product, reservation };
    };

    it('vender un apartado consume la pieza, lo marca vendido y cierra su seguimiento', async () => {
      const { product, reservation } = await reserve();
      expect(await stockOf(product.id)).toMatchObject({
        quantity: 3,
        reserved: 1,
      });
      const sale = await sell(seller.token, {
        status: 'sale',
        reservationId: reservation.id,
        items: [{ productId: product.id, quantity: 1 }],
        payments: [{ method: 'card', amount: 1000 }],
      }).expect(201);
      expect(sale.body.reservation).toMatchObject({
        id: reservation.id,
        status: 'fulfilled',
      });
      expect(sale.body.patient.id).toBe(patient.id);
      expect(await stockOf(product.id)).toMatchObject({
        quantity: 2,
        reserved: 0,
      });
      const saved = await repo(app, Reservation).findOneByOrFail({
        id: reservation.id,
      });
      expect(saved).toMatchObject({
        status: 'fulfilled',
        saleId: sale.body.id,
        resolvedByUserId: seller.id,
      });
      expect(saved.resolvedAt).not.toBeNull();
      const followUp = await repo(app, FollowUp).findOneByOrFail({
        refType: 'reservation',
        refId: reservation.id,
      });
      expect(followUp.status).toBe('done');
    });

    it('un apartado vencido, rechazado o de otra óptica no se vende', async () => {
      for (const status of ['expired', 'rejected'] as const) {
        const { product, reservation } = await reserve(1, status);
        const res = await sell(seller.token, {
          status: 'sale',
          reservationId: reservation.id,
          items: [{ productId: product.id, quantity: 1 }],
        }).expect(409);
        expect(res.body.code).toBe('RESERVATION_INACTIVE');
      }
      const { product, reservation } = await reserve();
      await sell(other.token, {
        status: 'sale',
        reservationId: reservation.id,
        items: [{ productId: product.id, quantity: 1 }],
      }).expect(404);
    });
  });

  describe('laboratorio', () => {
    let saleId: number;
    let orderId: number;

    it('la venta exige receta para generar la orden de laboratorio', async () => {
      const res = await sell(seller.token, {
        status: 'sale',
        patientId: patient.id,
        items: [{ productId: lens.id, quantity: 1 }],
        labOrder: {},
      }).expect(400);
      expect(res.body.code).toBe('PRESCRIPTION_REQUIRED');
    });

    it('crea la orden con la receta, el armazón y el detalle de la mica', async () => {
      const sale = await sell(seller.token, {
        status: 'sale',
        patientId: patient.id,
        prescription: rx,
        prescriptionFileId: rxFileId,
        items: [
          { productId: frame.id, quantity: 1, warrantyMonths: 12 },
          {
            productId: lens.id,
            quantity: 1,
            lensDetail: { design: 'progressive', treatments: ['blue_filter'] },
          },
        ],
        payments: [{ method: 'card', amount: 1000 }],
        labOrder: { labName: 'Taller propio', promisedOn: '2020-01-01' },
      }).expect(201);
      saleId = sale.body.id;
      expect(sale.body.labOrders).toHaveLength(1);
      orderId = sale.body.labOrders[0].id;
      const order = await http()
        .get(`/api/lab-orders/${orderId}`)
        .set(as(optometrist.token))
        .expect(200);
      expect(order.body).toMatchObject({
        status: 'ordered',
        frameDescription: 'Ray-Ban RB3025',
        lensDetail: { design: 'progressive' },
        late: true,
        sale: { id: saleId, balance: 500 },
      });
      expect(order.body.folio).toMatch(/^L-\d{6}$/);
      expect(order.body.history).toHaveLength(1);
    });

    it('lista, filtra atrasadas y cuenta el tablero', async () => {
      const late = await http()
        .get('/api/lab-orders?late=true')
        .set(as(lab.token))
        .expect(200);
      expect(
        rows<{ id: number }>(late.body.items).map((item) => item.id),
      ).toContain(orderId);
      const search = await http()
        .get('/api/lab-orders?q=Ana')
        .set(as(lab.token))
        .expect(200);
      expect(search.body.total).toBeGreaterThanOrEqual(1);
      const board = await http()
        .get('/api/lab-orders/board')
        .set(as(cashier.token))
        .expect(200);
      expect(board.body.counts.ordered).toBeGreaterThanOrEqual(1);
      expect(board.body.late).toBeGreaterThanOrEqual(1);
    });

    it('avanza de estado, avisa al estar lista y no retrocede salvo el dueño', async () => {
      await http()
        .post(`/api/lab-orders/${orderId}/status`)
        .set(as(cashier.token))
        .send({ status: 'in_lab' })
        .expect(403);
      await http()
        .post(`/api/lab-orders/${orderId}/status`)
        .set(as(lab.token))
        .send({ status: 'in_lab', note: 'Enviado' })
        .expect(201);
      await http()
        .post(`/api/lab-orders/${orderId}/status`)
        .set(as(lab.token))
        .send({ status: 'ordered' })
        .expect(409);
      const ready = await http()
        .post(`/api/lab-orders/${orderId}/status`)
        .set(as(lab.token))
        .send({ status: 'ready' })
        .expect(201);
      expect(ready.body.notifiedAt).not.toBeNull();
      expect(ready.body.whatsappLink).toContain('wa.me/523312345678');
      expect(
        rows<{ status: string }>(ready.body.history).map((e) => e.status),
      ).toEqual(['ordered', 'in_lab', 'ready']);
      expect(ready.body.history[1].userName).toBeTruthy();
      const messages = await repo(app, Message).findBy({
        refType: 'lab_order',
        refId: orderId,
      });
      expect(messages).toHaveLength(1);
      expect(messages[0]).toMatchObject({
        channel: 'email',
        to: 'ana@ventas.mx',
      });
      const pickup = await repo(app, FollowUp).findOneByOrFail({
        refType: 'lab_order',
        refId: orderId,
      });
      expect(pickup).toMatchObject({ type: 'pickup', status: 'pending' });
    });

    it('al entregarse cierra el seguimiento y marca la venta entregada con su garantía', async () => {
      const delivered = await http()
        .post(`/api/lab-orders/${orderId}/status`)
        .set(as(seller.token))
        .send({ status: 'delivered' })
        .expect(201);
      expect(delivered.body.status).toBe('delivered');
      const pickup = await repo(app, FollowUp).findOneByOrFail({
        refType: 'lab_order',
        refId: orderId,
      });
      expect(pickup.status).toBe('done');
      const sale = await repo(app, Sale).findOneByOrFail({ id: saleId });
      expect(sale.deliveredAt).not.toBeNull();
      const warranty = await repo(app, FollowUp).findOneByOrFail({
        patientId: patient.id,
        type: 'warranty',
      });
      expect(warranty.status).toBe('pending');
      await http()
        .patch(`/api/lab-orders/${orderId}`)
        .set(as(lab.token))
        .send({ notes: 'tarde' })
        .expect(409);
      await http()
        .post(`/api/lab-orders/${orderId}/status`)
        .set(as(seller.token))
        .send({ status: 'ready' })
        .expect(409);
      await http()
        .post(`/api/lab-orders/${orderId}/status`)
        .set(as(owner.token))
        .send({ status: 'ready' })
        .expect(201);
    });

    it('una orden manual exige venta vigente y se edita', async () => {
      const quote = await sell(seller.token, {
        status: 'quote',
        items: [{ productId: lens.id, quantity: 1 }],
      }).expect(201);
      await http()
        .post('/api/lab-orders')
        .set(as(lab.token))
        .send({ saleId: quote.body.id, prescription: rx })
        .expect(409);
      const created = await http()
        .post('/api/lab-orders')
        .set(as(lab.token))
        .send({ saleId, prescription: rx, labName: 'Lab Externo' })
        .expect(201);
      const edited = await http()
        .patch(`/api/lab-orders/${created.body.id}`)
        .set(as(lab.token))
        .send({ promisedOn: '2099-01-01', notes: 'Urgente' })
        .expect(200);
      expect(edited.body).toMatchObject({
        promisedOn: '2099-01-01',
        notes: 'Urgente',
        late: false,
      });
      await http()
        .post('/api/lab-orders')
        .set(as(lab.token))
        .send({ saleId: 999999 })
        .expect(404);
    });
  });

  describe('entrega, cancelación, ticket y permisos', () => {
    it('no entrega con saldo salvo que el dueño fuerce', async () => {
      const sale = await sell(seller.token, {
        status: 'sale',
        items: [{ productId: frame.id, quantity: 1 }],
        payments: [{ method: 'card', amount: 300 }],
      }).expect(201);
      const path = `/api/sales/${sale.body.id}/deliver`;
      const pending = await http()
        .post(path)
        .set(as(seller.token))
        .send({})
        .expect(409);
      expect(pending.body.code).toBe('BALANCE_PENDING');
      await http()
        .post(path)
        .set(as(seller.token))
        .send({ force: true })
        .expect(403);
      const forced = await http()
        .post(path)
        .set(as(owner.token))
        .send({ force: true })
        .expect(201);
      expect(forced.body.deliveredAt).not.toBeNull();
      await http().post(path).set(as(owner.token)).send({}).expect(409);
    });

    it('solo el dueño cancela: regresa existencias, anula pagos y cancela la orden', async () => {
      const before = (await stockOf(frame.id))!.quantity;
      const sale = await sell(seller.token, {
        status: 'sale',
        patientId: patient.id,
        prescription: rx,
        prescriptionFileId: rxFileId,
        items: [{ productId: frame.id, quantity: 2 }],
        payments: [{ method: 'card', amount: 2000 }],
        labOrder: {},
      }).expect(201);
      expect((await stockOf(frame.id))!.quantity).toBe(before - 2);
      const path = `/api/sales/${sale.body.id}/cancel`;
      await http()
        .post(path)
        .set(as(seller.token))
        .send({ reason: 'Se arrepintió' })
        .expect(403);
      await http().post(path).set(as(owner.token)).send({}).expect(400);
      const cancelled = await http()
        .post(path)
        .set(as(owner.token))
        .send({ reason: 'Se arrepintió' })
        .expect(201);
      expect(cancelled.body).toMatchObject({
        status: 'cancelled',
        paid: 0,
        cancelReason: 'Se arrepintió',
      });
      expect((await stockOf(frame.id))!.quantity).toBe(before);
      const payments = await repo(app, Payment).findBy({
        saleId: sale.body.id,
      });
      expect(payments.every((payment) => payment.voidedAt)).toBe(true);
      const order = await http()
        .get(`/api/lab-orders/${sale.body.labOrders[0].id}`)
        .set(as(owner.token))
        .expect(200);
      expect(order.body.status).toBe('cancelled');
      await http()
        .post(path)
        .set(as(owner.token))
        .send({ reason: 'otra vez' })
        .expect(409);
      await http()
        .post(`/api/sales/${sale.body.id}/payments`)
        .set(as(seller.token))
        .send({ method: 'card', amount: 10 })
        .expect(409);
    });

    it('arma el ticket con el IVA desglosado y la fecha local', async () => {
      const sale = await sell(seller.token, {
        status: 'sale',
        patientId: patient.id,
        items: [{ productId: frame.id, quantity: 1, discount: 200 }],
        discount: 100,
        payments: [{ method: 'card', amount: 400 }],
      }).expect(201);
      const ticket = await http()
        .get(`/api/sales/${sale.body.id}/ticket`)
        .set(as(optometrist.token))
        .expect(200);
      expect(ticket.body).toMatchObject({
        folio: sale.body.folio,
        subtotal: 800,
        discount: 100,
        total: 700,
        tax: { subtotal: 603.45, tax: 96.55 },
        paid: 400,
        balance: 300,
        patient: 'Ana López',
        optica: { name: 'Óptica Norte' },
        branch: { name: 'Matriz', timezone: 'America/Mexico_City' },
      });
      expect(ticket.body.date).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    });

    it('lista con filtros y búsqueda por folio, nombre o teléfono', async () => {
      const open = await http()
        .get('/api/sales?withBalance=true&status=open')
        .set(as(optometrist.token))
        .expect(200);
      expect(open.body.items.length).toBeGreaterThan(0);
      expect(
        rows<{ balance: number }>(open.body.items).every(
          (sale) => sale.balance > 0,
        ),
      ).toBe(true);
      const byPhone = await http()
        .get('/api/sales?q=33123&patientId=' + patient.id)
        .set(as(seller.token))
        .expect(200);
      expect(byPhone.body.total).toBeGreaterThan(0);
      const byName = await http()
        .get('/api/sales?q=l%C3%B3pez')
        .set(as(seller.token))
        .expect(200);
      expect(byName.body.total).toBe(byPhone.body.total);
      const today = new Date().toISOString().slice(0, 10);
      const future = await http()
        .get(`/api/sales?from=2099-01-01&to=2099-01-02`)
        .set(as(seller.token))
        .expect(200);
      expect(future.body.total).toBe(0);
      await http()
        .get(`/api/sales?from=${today}&to=2099-02-30`)
        .set(as(seller.token))
        .expect(400);
    });

    it('un optometrista, el laboratorio o un anónimo no venden ni cobran', async () => {
      const body = {
        status: 'sale',
        items: [{ productId: lens.id, quantity: 1 }],
      };
      await sell(optometrist.token, body).expect(403);
      await sell(lab.token, body).expect(403);
      await http().post('/api/sales').send(body).expect(401);
      await http()
        .post('/api/sales/1/payments')
        .set(as(optometrist.token))
        .send({ method: 'card', amount: 1 })
        .expect(403);
      await http().get('/api/sales').set(as(lab.token)).expect(200);
    });

    it('otra óptica no ve ni toca ventas, órdenes, productos ni pacientes', async () => {
      const sale = await sell(seller.token, {
        status: 'quote',
        items: [{ productId: lens.id, quantity: 1 }],
      }).expect(201);
      const id = sale.body.id;
      await http().get(`/api/sales/${id}`).set(as(other.token)).expect(404);
      await http()
        .get(`/api/sales/${id}/ticket`)
        .set(as(other.token))
        .expect(404);
      await http()
        .post(`/api/sales/${id}/convert`)
        .set(as(other.token))
        .send({})
        .expect(404);
      await http()
        .post(`/api/sales/${id}/cancel`)
        .set(as(other.token))
        .send({ reason: 'intento' })
        .expect(404);
      await http().get('/api/lab-orders/1').set(as(other.token)).expect(404);
      await http()
        .post('/api/lab-orders')
        .set(as(other.token))
        .send({ saleId: id, prescription: rx })
        .expect(404);
      await sell(other.token, {
        status: 'quote',
        items: [{ productId: lens.id, quantity: 1 }],
      }).expect(404);
      await sell(other.token, {
        status: 'quote',
        patientId: patient.id,
        items: [
          { kind: 'service', description: 'x', quantity: 1, unitPrice: 1 },
        ],
      }).expect(404);
      const list = await http()
        .get('/api/sales')
        .set(as(other.token))
        .expect(200);
      expect(list.body.total).toBe(0);
    });
  });
});
