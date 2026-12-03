import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { addDays, localDate } from '../src/common/dates';
import { Product } from '../src/inventory/product.entity';
import { StockService } from '../src/inventory/stock.service';
import { Optica } from '../src/opticas/optica.entity';
import { Patient } from '../src/patients/patient.entity';
import { Reservation } from '../src/portal/reservation.entity';
import { User } from '../src/users/user.entity';
import {
  addStaff,
  bearer,
  createTestApp,
  registerOptica,
  repo,
  TestOptica,
  UserRole,
} from './helpers';

const issuer = {
  rfc: 'OPT010101AB1',
  legalName: 'Óptica Norte SA de CV',
  taxRegime: '601',
  cfdiUse: 'G03',
  postalCode: '44100',
};
const receiver = {
  rfc: 'XAXX010101000',
  legalName: 'Ana López',
  taxRegime: '605',
  cfdiUse: 'D01',
  postalCode: '44200',
};

const rows = <T>(value: unknown) => value as T[];

describe('Caja, facturación y reportes (e2e)', () => {
  let app: INestApplication<App>;
  let owner: TestOptica;
  let other: TestOptica;
  let sellerA: { token: string; id: number };
  let sellerB: { token: string; id: number };
  let cashier: { token: string; id: number };
  let optometrist: { token: string; id: number };
  let frame: Product;
  let patient: Patient;
  const http = () => request(app.getHttpServer());
  const as = (token: string) => bearer(token);

  const sell = (token: string, body: object) =>
    http().post('/api/sales').set(as(token)).send(body);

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

  beforeAll(async () => {
    app = await createTestApp();
    owner = await registerOptica(app, 'Óptica Norte', 'dueno@norte.mx');
    other = await registerOptica(app, 'Óptica Sur', 'dueno@sur.mx');
    await http()
      .post('/api/billing/subscribe')
      .set(as(owner.token))
      .send({ plan: 'optica', interval: 'month', tokenId: 'tok_test_4242' })
      .expect(200);
    sellerA = await addStaff(app, owner, 'a@norte.mx', UserRole.Seller);
    sellerB = await addStaff(app, owner, 'b@norte.mx', UserRole.Seller);
    cashier = await addStaff(app, owner, 'c@norte.mx', UserRole.Cashier);
    optometrist = await addStaff(
      app,
      owner,
      'o@norte.mx',
      UserRole.Optometrist,
    );
    await repo(app, User).update({ id: sellerA.id }, { commissionRate: '10' });
    await repo(app, User).update({ id: sellerB.id }, { commissionRate: '5' });
    frame = await repo(app, Product).save(
      repo(app, Product).create({
        opticaId: owner.opticaId,
        kind: 'frame',
        name: 'Armazón Reportes',
        brand: 'Oakley',
        price: 1000,
        cost: 400,
        tracksStock: true,
      }),
    );
    await addStock(frame.id, 20);
    patient = await repo(app, Patient).save(
      repo(app, Patient).create({
        opticaId: owner.opticaId,
        branchId: owner.branchId,
        firstName: 'Ana',
        lastName: 'López',
        phone: '3312345678',
      }),
    );
  });

  afterAll(() => app.close());

  describe('caja', () => {
    it('abre, rechaza una segunda y cuadra el corte con efectivo, entradas y salidas', async () => {
      expect(
        (
          await http()
            .get('/api/cash/current')
            .set(as(cashier.token))
            .expect(200)
        ).body,
      ).toBeNull();
      await http()
        .post('/api/cash/open')
        .set(as(optometrist.token))
        .send({ openingAmount: 100 })
        .expect(403);
      await http()
        .post('/api/cash/open')
        .set(as(cashier.token))
        .send({ openingAmount: 500 })
        .expect(201);
      const again = await http()
        .post('/api/cash/open')
        .set(as(sellerA.token))
        .send({ openingAmount: 1 })
        .expect(409);
      expect(again.body.code).toBe('CASH_ALREADY_OPEN');

      await sell(sellerA.token, {
        status: 'sale',
        items: [{ productId: frame.id, quantity: 1 }],
        payments: [{ method: 'cash', amount: 1000 }],
      }).expect(201);
      const card = await sell(sellerA.token, {
        status: 'sale',
        items: [{ productId: frame.id, quantity: 1 }],
        payments: [{ method: 'card', amount: 1000 }],
      }).expect(201);
      const voided = await sell(sellerA.token, {
        status: 'sale',
        items: [{ productId: frame.id, quantity: 1 }],
        payments: [{ method: 'cash', amount: 1000 }],
      }).expect(201);
      await http()
        .post(
          `/api/sales/${voided.body.id}/payments/${voided.body.payments[0].id}/void`,
        )
        .set(as(cashier.token))
        .expect(201);
      await http()
        .post('/api/cash/movements')
        .set(as(cashier.token))
        .send({ type: 'in', amount: 200, reason: 'Cambio del banco' })
        .expect(201);
      const afterOut = await http()
        .post('/api/cash/movements')
        .set(as(sellerA.token))
        .send({ type: 'out', amount: 300, reason: 'Papelería' })
        .expect(201);
      expect(afterOut.body.totals).toMatchObject({
        byMethod: { cash: 1000, card: 1000 },
        paymentsCount: 3 - 1,
        cashIn: 200,
        cashOut: 300,
        expectedCash: 1400,
      });
      const tooMuch = await http()
        .post('/api/cash/movements')
        .set(as(cashier.token))
        .send({ type: 'out', amount: 1400.01, reason: 'Retiro' })
        .expect(409);
      expect(tooMuch.body.code).toBe('INSUFFICIENT_CASH');
      expect(card.body.payments[0].cashSessionId).toBe(afterOut.body.id);

      const closed = await http()
        .post('/api/cash/close')
        .set(as(cashier.token))
        .send({ countedAmount: 1350, notes: 'Faltan 50' })
        .expect(201);
      expect(closed.body).toMatchObject({
        expectedAmount: 1400,
        countedAmount: 1350,
        difference: -50,
        closedBy: { id: cashier.id },
        openedBy: { id: cashier.id },
      });
      expect(closed.body.closedAt).not.toBeNull();
      expect(
        rows<{ saleFolio: string }>(closed.body.payments)[0].saleFolio,
      ).toMatch(/^V-/);
      expect(closed.body.movements).toHaveLength(2);
      await http()
        .post('/api/cash/close')
        .set(as(cashier.token))
        .send({ countedAmount: 0 })
        .expect(409);
      await http()
        .post('/api/cash/movements')
        .set(as(cashier.token))
        .send({ type: 'in', amount: 1, reason: 'Sin caja' })
        .expect(409);
    });

    it('lista y detalla cortes, solo de la propia óptica', async () => {
      const list = await http()
        .get('/api/cash/sessions')
        .set(as(cashier.token))
        .expect(200);
      expect(list.body.total).toBe(1);
      expect(list.body.items[0]).toMatchObject({ difference: -50 });
      const id = list.body.items[0].id;
      const detail = await http()
        .get(`/api/cash/sessions/${id}`)
        .set(as(owner.token))
        .expect(200);
      expect(detail.body.totals.expectedCash).toBe(1400);
      await http()
        .get(`/api/cash/sessions/${id}`)
        .set(as(other.token))
        .expect(404);
      await http()
        .get('/api/cash/sessions')
        .set(as(optometrist.token))
        .expect(403);
      const none = await http()
        .get('/api/cash/sessions?from=2099-01-01&to=2099-01-31')
        .set(as(owner.token))
        .expect(200);
      expect(none.body.total).toBe(0);
    });
  });

  describe('facturación simulada', () => {
    let saleId: number;
    let invoiceId: number;

    beforeAll(async () => {
      const sale = await sell(sellerA.token, {
        status: 'sale',
        patientId: patient.id,
        items: [{ productId: frame.id, quantity: 1 }],
        discount: 160,
        payments: [{ method: 'transfer', amount: 400 }],
      }).expect(201);
      saleId = sale.body.id;
    });

    it('expone los catálogos del SAT y solo la caja y el dueño facturan', async () => {
      const catalogs = await http()
        .get('/api/invoices/catalogs')
        .set(as(cashier.token))
        .expect(200);
      expect(catalogs.body.taxRegimes).toContainEqual({
        key: '605',
        description: expect.any(String),
      });
      expect(
        rows<{ key: string }>(catalogs.body.paymentForms).map((f) => f.key),
      ).toContain('03');
      await http()
        .get('/api/invoices/catalogs')
        .set(as(sellerA.token))
        .expect(403);
      await http()
        .post('/api/invoices')
        .set(as(sellerA.token))
        .send({ saleId, receiver })
        .expect(403);
    });

    it('exige los datos fiscales de la óptica y del receptor', async () => {
      const noFiscal = await http()
        .post('/api/invoices')
        .set(as(cashier.token))
        .send({ saleId, receiver })
        .expect(409);
      expect(noFiscal.body.code).toBe('FISCAL_REQUIRED');
      await repo(app, Optica).update(
        { id: owner.opticaId },
        { fiscal: issuer },
      );
      const noReceiver = await http()
        .post('/api/invoices')
        .set(as(cashier.token))
        .send({ saleId })
        .expect(400);
      expect(noReceiver.body.code).toBe('RECEIVER_REQUIRED');
      await http()
        .post('/api/invoices')
        .set(as(cashier.token))
        .send({ saleId, receiver: { ...receiver, rfc: 'malo' } })
        .expect(400);
    });

    it('timbra simulada con IVA desglosado, PPD por saldo y guarda al receptor', async () => {
      const created = await http()
        .post('/api/invoices')
        .set(as(cashier.token))
        .send({ saleId, receiver, saveReceiver: true })
        .expect(201);
      invoiceId = created.body.id;
      expect(created.body).toMatchObject({
        status: 'stamped',
        series: 'F',
        simulated: true,
        paymentMethod: 'PPD',
        paymentForm: '99',
        total: 840,
        subtotal: 724.14,
        tax: 115.86,
        issuer: { rfc: 'OPT010101AB1' },
        receiver: { rfc: 'XAXX010101000', cfdiUseName: expect.any(String) },
        sale: { id: saleId },
      });
      expect(created.body.subtotal + created.body.tax).toBeCloseTo(840, 2);
      expect(created.body.uuid).toMatch(/^[0-9a-f-]{36}$/);
      expect(created.body.legend).toContain('simulada');
      expect(created.body.concepts[0]).toMatchObject({
        quantity: 1,
        amount: 1000,
        subtotal: 862.07,
        tax: 137.93,
      });
      expect(created.body.saleDiscount).toBe(160);
      const saved = await repo(app, Patient).findOneByOrFail({
        id: patient.id,
      });
      expect(saved.fiscal).toMatchObject({ rfc: 'XAXX010101000' });
    });

    it('no se duplica y la venta facturada no se cancela hasta cancelar la factura', async () => {
      const dup = await http()
        .post('/api/invoices')
        .set(as(owner.token))
        .send({ saleId })
        .expect(409);
      expect(dup.body.code).toBe('ALREADY_INVOICED');
      const sale = await http()
        .get(`/api/sales/${saleId}`)
        .set(as(owner.token))
        .expect(200);
      expect(sale.body.invoice).toMatchObject({
        id: invoiceId,
        status: 'stamped',
      });
      const blocked = await http()
        .post(`/api/sales/${saleId}/cancel`)
        .set(as(owner.token))
        .send({ reason: 'Error de captura' })
        .expect(409);
      expect(blocked.body.code).toBe('INVOICED');
      const cancelled = await http()
        .post(`/api/invoices/${invoiceId}/cancel`)
        .set(as(cashier.token))
        .send({ reason: 'Datos incorrectos' })
        .expect(201);
      expect(cancelled.body.status).toBe('cancelled');
      await http()
        .post(`/api/invoices/${invoiceId}/cancel`)
        .set(as(cashier.token))
        .send({ reason: 'Otra vez' })
        .expect(409);
      const reissued = await http()
        .post('/api/invoices')
        .set(as(cashier.token))
        .send({ saleId, paymentForm: '03' })
        .expect(201);
      expect(reissued.body.receiver.rfc).toBe('XAXX010101000');
      expect(reissued.body.folio).not.toBe(cancelled.body.folio);
    });

    it('una venta liquidada sale PUE con la forma de pago de su cobro', async () => {
      const paid = await sell(sellerA.token, {
        status: 'sale',
        items: [{ productId: frame.id, quantity: 1 }],
        payments: [{ method: 'card', amount: 1000 }],
      }).expect(201);
      const invoice = await http()
        .post('/api/invoices')
        .set(as(owner.token))
        .send({ saleId: paid.body.id, receiver })
        .expect(201);
      expect(invoice.body).toMatchObject({
        paymentMethod: 'PUE',
        paymentForm: '04',
        subtotal: 862.07,
        tax: 137.93,
      });
      const quote = await sell(sellerA.token, {
        status: 'quote',
        items: [{ productId: frame.id, quantity: 1 }],
      }).expect(201);
      await http()
        .post('/api/invoices')
        .set(as(owner.token))
        .send({ saleId: quote.body.id, receiver })
        .expect(409);
    });

    it('lista, busca y aísla las facturas por óptica', async () => {
      const list = await http()
        .get('/api/invoices?q=xaxx&status=stamped')
        .set(as(cashier.token))
        .expect(200);
      expect(list.body.total).toBe(2);
      expect(list.body.items[0]).toMatchObject({ simulated: true });
      const cancelled = await http()
        .get('/api/invoices?status=cancelled')
        .set(as(owner.token))
        .expect(200);
      expect(cancelled.body.total).toBe(1);
      await http()
        .get(`/api/invoices/${invoiceId}`)
        .set(as(other.token))
        .expect(404);
      await http()
        .post('/api/invoices')
        .set(as(other.token))
        .send({ saleId, receiver })
        .expect((res) => expect([404, 409]).toContain(res.status));
      const mine = await http()
        .get('/api/invoices')
        .set(as(other.token))
        .expect(200);
      expect(mine.body.total).toBe(0);
    });
  });

  describe('reportes', () => {
    let from: string;
    let to: string;
    let range: string;

    beforeAll(async () => {
      const second = await registerOptica(app, 'Óptica Reportes', 'rep@r.mx');
      await http()
        .post('/api/billing/subscribe')
        .set(as(second.token))
        .send({ plan: 'optica', interval: 'month', tokenId: 'tok_test_4242' })
        .expect(200);
      const today = localDate(new Date(), 'America/Mexico_City');
      from = addDays(today, -1);
      to = addDays(today, 1);
      range = `from=${from}&to=${to}`;
      const owner2 = second;
      const seller1 = await addStaff(app, owner2, 'v1@r.mx', UserRole.Seller);
      const seller2 = await addStaff(app, owner2, 'v2@r.mx', UserRole.Seller);
      const cash2 = await addStaff(app, owner2, 'c@r.mx', UserRole.Cashier);
      await repo(app, User).update(
        { id: seller1.id },
        { commissionRate: '10' },
      );
      await repo(app, User).update({ id: seller2.id }, { commissionRate: '5' });
      const product = await repo(app, Product).save(
        repo(app, Product).create({
          opticaId: owner2.opticaId,
          kind: 'frame',
          name: 'Armazón R',
          brand: 'Vogue',
          price: 1000,
          cost: 300,
          tracksStock: true,
        }),
      );
      const stock = app.get(StockService);
      await stock.transaction((manager) =>
        stock.add(manager, {
          opticaId: owner2.opticaId,
          branchId: owner2.branchId,
          productId: product.id,
          quantity: 10,
        }),
      );
      await http()
        .post('/api/cash/open')
        .set(as(cash2.token))
        .send({ openingAmount: 0 })
        .expect(201);
      await sell(seller1.token, {
        status: 'sale',
        items: [{ productId: product.id, quantity: 1, discount: 100 }],
        payments: [{ method: 'card', amount: 900 }],
      }).expect(201);
      await sell(seller2.token, {
        status: 'sale',
        items: [{ productId: product.id, quantity: 2 }],
        payments: [{ method: 'cash', amount: 1500 }],
      }).expect(201);
      await sell(seller2.token, {
        status: 'quote',
        items: [{ productId: product.id, quantity: 1 }],
      }).expect(201);
      const cancelled = await sell(seller2.token, {
        status: 'sale',
        items: [{ productId: product.id, quantity: 1 }],
        payments: [{ method: 'card', amount: 1000 }],
      }).expect(201);
      await http()
        .post(`/api/sales/${cancelled.body.id}/cancel`)
        .set(as(owner2.token))
        .send({ reason: 'Prueba' })
        .expect(201);
      await repo(app, Reservation).save(
        repo(app, Reservation).create({
          opticaId: owner2.opticaId,
          branchId: owner2.branchId,
          productId: product.id,
          code: 'AP-REP001',
          price: 1000,
          customerName: 'X',
          customerPhone: '3300000000',
          status: 'fulfilled',
          confirmedAt: new Date(),
          expiresAt: new Date(),
          privacyAcceptedAt: new Date(),
        }),
      );
      await repo(app, Reservation).save(
        repo(app, Reservation).create({
          opticaId: owner2.opticaId,
          branchId: owner2.branchId,
          productId: product.id,
          code: 'AP-REP002',
          price: 1000,
          customerName: 'Y',
          customerPhone: '3300000001',
          status: 'expired',
          expiresAt: new Date(),
          privacyAcceptedAt: new Date(),
        }),
      );
      tokens = {
        owner: owner2.token,
        seller1: seller1.token,
        seller2: seller2.token,
        ids: { seller1: seller1.id, seller2: seller2.id },
      };
    });

    let tokens: {
      owner: string;
      seller1: string;
      seller2: string;
      ids: { seller1: number; seller2: number };
    };

    it('ventas: totales cuadran con dos vendedores y dos métodos', async () => {
      const report = await http()
        .get(`/api/reports/sales?${range}`)
        .set(as(tokens.owner))
        .expect(200);
      expect(report.body.summary).toEqual({
        sales: 2,
        sold: 2900,
        collected: 2400,
        discounts: 100,
        averageTicket: 1450,
      });
      expect(report.body.breakdown).toHaveLength(1);
      expect(report.body.breakdown[0]).toMatchObject({
        sold: 2900,
        collected: 2400,
      });

      const bySeller = await http()
        .get(`/api/reports/sales?${range}&groupBy=seller`)
        .set(as(tokens.owner))
        .expect(200);
      const sellerRows = Object.fromEntries(
        rows<{ key: string }>(bySeller.body.breakdown).map((row) => [
          row.key,
          row,
        ]),
      );
      expect(sellerRows[String(tokens.ids.seller1)]).toMatchObject({
        sold: 900,
        collected: 900,
        sales: 1,
      });
      expect(sellerRows[String(tokens.ids.seller2)]).toMatchObject({
        sold: 2000,
        collected: 1500,
      });

      const byMethod = await http()
        .get(`/api/reports/sales?${range}&groupBy=method`)
        .set(as(tokens.owner))
        .expect(200);
      expect(
        Object.fromEntries(
          rows<{ key: string; collected: number }>(byMethod.body.breakdown).map(
            (row) => [row.key, row.collected],
          ),
        ),
      ).toEqual({ card: 900, cash: 1500 });
      const totalCollected = rows<{ collected: number }>(
        byMethod.body.breakdown,
      ).reduce((sum, row) => sum + row.collected, 0);
      expect(totalCollected).toBe(report.body.summary.collected);

      const byBranch = await http()
        .get(`/api/reports/sales?${range}&groupBy=branch`)
        .set(as(tokens.owner))
        .expect(200);
      expect(byBranch.body.breakdown[0]).toMatchObject({
        label: 'Matriz',
        sold: 2900,
      });
    });

    it('rangos inválidos o demasiado largos se rechazan; un vendedor no ve ventas', async () => {
      const long = await http()
        .get('/api/reports/sales?from=2025-01-01&to=2026-06-01')
        .set(as(tokens.owner))
        .expect(400);
      expect(long.body.code).toBe('RANGE_TOO_LARGE');
      await http()
        .get(`/api/reports/sales?from=${to}&to=${from}`)
        .set(as(tokens.owner))
        .expect(400);
      await http().get('/api/reports/sales').set(as(tokens.owner)).expect(400);
      await http()
        .get(`/api/reports/sales?${range}`)
        .set(as(tokens.seller1))
        .expect(403);
      await http()
        .get(`/api/reports/receivables?${range}`)
        .set(as(tokens.seller1))
        .expect(403);
      await http()
        .get(`/api/reports/sales?${range}&branchId=999999`)
        .set(as(tokens.owner))
        .expect(400);
    });

    it('productos más vendidos con marca', async () => {
      const report = await http()
        .get(`/api/reports/products?${range}`)
        .set(as(tokens.owner))
        .expect(200);
      expect(report.body.items).toHaveLength(1);
      expect(report.body.items[0]).toMatchObject({
        brand: 'Vogue',
        kind: 'frame',
        units: 3,
        amount: 2900,
      });
    });

    it('comisiones: solo ventas liquidadas; cada vendedor ve solo las suyas', async () => {
      const all = await http()
        .get(`/api/reports/commissions?${range}`)
        .set(as(tokens.owner))
        .expect(200);
      expect(all.body.items).toHaveLength(1);
      expect(all.body.items[0]).toMatchObject({
        seller: { id: tokens.ids.seller1 },
        sold: 900,
        commissionRate: 10,
        commission: 90,
      });
      const mine = await http()
        .get(`/api/reports/commissions?${range}`)
        .set(as(tokens.seller2))
        .expect(200);
      expect(mine.body.items).toEqual([]);
      const own = await http()
        .get(`/api/reports/commissions?${range}`)
        .set(as(tokens.seller1))
        .expect(200);
      expect(own.body.totals.commission).toBe(90);
    });

    it('saldos por cobrar, laboratorio, apartados e inventario', async () => {
      const receivables = await http()
        .get(`/api/reports/receivables?${range}`)
        .set(as(tokens.owner))
        .expect(200);
      expect(receivables.body.items).toHaveLength(1);
      expect(receivables.body.items[0]).toMatchObject({
        total: 2000,
        paid: 1500,
        balance: 500,
        daysSinceSale: 0,
      });
      expect(receivables.body.totalBalance).toBe(500);

      const lab = await http()
        .get(`/api/reports/lab?${range}`)
        .set(as(tokens.owner))
        .expect(200);
      expect(lab.body).toMatchObject({
        total: 0,
        lateCount: 0,
        averageDaysToReady: null,
      });

      const reservations = await http()
        .get(`/api/reports/reservations?${range}`)
        .set(as(tokens.owner))
        .expect(200);
      expect(reservations.body).toMatchObject({
        created: 2,
        confirmed: 1,
        sold: 1,
        expired: 1,
        rejected: 0,
        soldRate: 50,
      });

      const inventory = await http()
        .get('/api/reports/inventory')
        .set(as(tokens.owner))
        .expect(200);
      expect(inventory.body.items[0]).toMatchObject({
        branch: 'Matriz',
        pieces: 7,
        valueAtPrice: 7000,
        valueAtCost: 2100,
      });
      expect(inventory.body.totals.pieces).toBe(7);
    });
  });
});
