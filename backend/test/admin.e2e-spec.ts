import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { OpticaSubscription } from '../src/billing/optica-subscription.entity';
import {
  addStaff,
  bearer,
  createAdminSession,
  createTestApp,
  PASSWORD,
  registerCustomer,
  registerOptica,
  repo,
  TestCustomer,
  TestOptica,
  UserRole,
} from './helpers';

describe('Consola del administrador de la plataforma (e2e)', () => {
  let app: INestApplication<App>;
  let admin: Record<string, string>;
  let norte: TestOptica;
  let sur: TestOptica;
  let seller: { token: string; id: number };
  let ana: TestCustomer;
  let beto: TestCustomer;
  let reservedProductId: number;
  const http = () => request(app.getHttpServer());

  const newProduct = async (
    who: TestOptica,
    name: string,
    published = true,
  ) => {
    const res = await http()
      .post('/api/products')
      .set(bearer(who.token))
      .send({
        kind: 'frame',
        name,
        price: 1200,
        published,
        initialStock: { branchId: who.branchId, quantity: 5 },
      })
      .expect(201);
    return res.body.id as number;
  };

  beforeAll(async () => {
    app = await createTestApp();
    admin = await createAdminSession(app, 'admin@consola.mx');
    norte = await registerOptica(app, 'Óptica Norte', 'dueno@norte.mx');
    sur = await registerOptica(app, 'Óptica Sur', 'dueno@sur.mx');
    await registerOptica(app, 'Óptica Oculta', 'dueno@oculta.mx');
    seller = await addStaff(app, norte, 'vende@norte.mx', UserRole.Seller);
    for (const who of [norte, sur]) {
      await http()
        .patch('/api/optica')
        .set(bearer(who.token))
        .send({ published: true })
        .expect(200);
    }
    reservedProductId = await newProduct(norte, 'Norte 1');
    await newProduct(norte, 'Norte 2');
    await newProduct(norte, 'Norte borrador', false);
    await newProduct(sur, 'Sur 1');
    ana = await registerCustomer(
      app,
      'Ana Consola',
      'ana@consola.mx',
      '3330000001',
    );
    beto = await registerCustomer(
      app,
      'Beto Consola',
      'beto@consola.mx',
      '3330000002',
    );
    for (const product of [
      reservedProductId,
      await newProduct(norte, 'Norte 3'),
    ]) {
      await http()
        .post('/api/portal/reservations')
        .set(ana.headers)
        .send({
          productId: product,
          branchId: norte.branchId,
          acceptPrivacy: true,
        })
        .expect(201);
    }
  });

  afterAll(() => app.close());

  it('solo entra el administrador de la plataforma', async () => {
    const paths = [
      '/api/admin/summary',
      '/api/admin/opticas',
      `/api/admin/opticas/${norte.opticaId}`,
      '/api/admin/customers',
      '/api/admin/billing',
    ];
    for (const path of paths) {
      await http().get(path).expect(401);
      await http().get(path).set(bearer(norte.token)).expect(403);
      await http().get(path).set(bearer(seller.token)).expect(403);
      await http().get(path).set(ana.headers).expect(403);
      await http().get(path).set(admin).expect(200);
    }
    await http()
      .patch(`/api/admin/customers/${ana.userId}`)
      .set(bearer(norte.token))
      .send({ active: false })
      .expect(403);
    await http()
      .patch('/api/admin/billing')
      .set(bearer(norte.token))
      .send({ enabled: false })
      .expect(403);
    await http()
      .patch(`/api/admin/opticas/${norte.opticaId}`)
      .set(bearer(norte.token))
      .send({ active: false })
      .expect(403);
  });

  it('el resumen cuenta ópticas, cuentas, clientes, productos, apartados y ventas', async () => {
    const summary = await http()
      .get('/api/admin/summary')
      .set(admin)
      .expect(200);
    expect(summary.body).toMatchObject({
      opticas: { total: 3, active: 3, published: 2 },
      staffAccounts: 4,
      customers: 2,
      publishedProducts: 4,
      reservations: { active: 2, thisMonth: 2 },
    });
    expect(summary.body.sales).toEqual({
      thisMonthCount: 0,
      thisMonthAmount: 0,
    });
  });

  it('las ventas del mes suman el número y el importe', async () => {
    const before = (
      await http().get('/api/admin/summary').set(admin).expect(200)
    ).body.sales as { thisMonthCount: number; thisMonthAmount: number };
    const productId = await newProduct(sur, 'Sur para vender');
    await http()
      .post('/api/sales')
      .set(bearer(sur.token))
      .send({
        status: 'sale',
        items: [{ productId, quantity: 1 }],
        payments: [{ method: 'card', amount: 1200 }],
      })
      .expect(201);
    const after = (
      await http().get('/api/admin/summary').set(admin).expect(200)
    ).body.sales as { thisMonthCount: number; thisMonthAmount: number };
    expect(after.thisMonthCount).toBe(before.thisMonthCount + 1);
    expect(after.thisMonthAmount).toBe(before.thisMonthAmount + 1200);
  });

  describe('ópticas', () => {
    it('lista con conteos, busca y pagina', async () => {
      await repo(app, OpticaSubscription).save({
        opticaId: sur.opticaId,
        plan: 'red',
        nextPlan: 'red',
        status: 'active',
        trialEndsAt: new Date(),
        paidUntil: new Date(Date.now() + 30 * 86_400_000),
      });
      const list = await http()
        .get('/api/admin/opticas')
        .set(admin)
        .expect(200);
      expect(list.body).toMatchObject({ total: 3, page: 1, limit: 20 });
      const byName = Object.fromEntries(
        (list.body.items as { name: string; createdAt: string }[]).map(
          (item) => [item.name, item],
        ),
      );
      expect(byName['Óptica Norte']).toMatchObject({
        id: norte.opticaId,
        slug: norte.slug,
        active: true,
        published: true,
        branchCount: 1,
        accountCount: 2,
        publishedProducts: 3,
        activeReservations: 2,
        plan: 'basico',
        subscriptionStatus: 'trialing',
      });
      expect(byName['Óptica Norte'].createdAt).toEqual(expect.any(String));
      expect(byName['Óptica Sur']).toMatchObject({
        accountCount: 1,
        plan: 'red',
        subscriptionStatus: 'active',
        activeReservations: 0,
      });
      expect(byName['Óptica Oculta']).toMatchObject({
        published: false,
        publishedProducts: 0,
      });
      expect(JSON.stringify(list.body)).not.toContain('joinCode');

      const search = await http()
        .get('/api/admin/opticas?q=oculta')
        .set(admin)
        .expect(200);
      expect(search.body.total).toBe(1);
      const first = await http()
        .get('/api/admin/opticas?limit=2')
        .set(admin)
        .expect(200);
      const second = await http()
        .get('/api/admin/opticas?limit=2&page=2')
        .set(admin)
        .expect(200);
      expect(first.body.items).toHaveLength(2);
      expect(second.body.items).toHaveLength(1);
      expect(second.body.total).toBe(3);
    });

    it('el detalle trae sucursales y personal', async () => {
      const detail = await http()
        .get(`/api/admin/opticas/${norte.opticaId}`)
        .set(admin)
        .expect(200);
      expect(detail.body).toMatchObject({
        name: 'Óptica Norte',
        accountCount: 2,
      });
      expect(detail.body.branches).toEqual([
        expect.objectContaining({
          id: norte.branchId,
          name: 'Matriz',
          active: true,
        }),
      ]);
      expect(
        (
          detail.body.staff as {
            email: string;
            role: string;
            active: boolean;
          }[]
        )
          .map((member) => [member.email, member.role, member.active])
          .sort(),
      ).toEqual([
        ['dueno@norte.mx', 'owner', true],
        ['vende@norte.mx', 'seller', true],
      ]);
      await http().get('/api/admin/opticas/999999').set(admin).expect(404);
      await http().get('/api/admin/opticas/abc').set(admin).expect(400);
    });

    it('publicar y despublicar cambia el portal', async () => {
      await http().get(`/api/public/opticas/${norte.slug}`).expect(200);
      const off = await http()
        .patch(`/api/admin/opticas/${norte.opticaId}`)
        .set(admin)
        .send({ published: false })
        .expect(200);
      expect(off.body.published).toBe(false);
      await http().get(`/api/public/opticas/${norte.slug}`).expect(404);
      await http()
        .patch(`/api/admin/opticas/${norte.opticaId}`)
        .set(admin)
        .send({ published: true, name: 'Óptica Norte' })
        .expect(200);
      await http().get(`/api/public/opticas/${norte.slug}`).expect(200);
      await http()
        .patch(`/api/admin/opticas/${norte.opticaId}`)
        .set(admin)
        .send({ plan: 'red' })
        .expect(400);
      await http()
        .patch('/api/admin/opticas/999999')
        .set(admin)
        .send({ active: false })
        .expect(404);
    });

    it('desactivar una óptica saca a su personal y la quita del portal', async () => {
      await http()
        .get('/api/reservations')
        .set(bearer(seller.token))
        .expect(200);
      await http()
        .patch(`/api/admin/opticas/${norte.opticaId}`)
        .set(admin)
        .send({ active: false })
        .expect(200);
      await http()
        .get('/api/reservations')
        .set(bearer(seller.token))
        .expect(401);
      await http().get('/api/branches').set(bearer(norte.token)).expect(401);
      const login = await http()
        .post('/api/auth/login')
        .send({ email: 'vende@norte.mx', password: PASSWORD });
      expect(login.status).toBe(403);
      expect(login.body.code).toBe('ACCOUNT_DISABLED');
      await http().get(`/api/public/opticas/${norte.slug}`).expect(404);
      await http().get(`/api/public/products/${reservedProductId}`).expect(404);
      const search = await http()
        .get('/api/public/products?q=Norte')
        .expect(200);
      expect(search.body.total).toBe(0);
      await http()
        .post('/api/portal/reservations')
        .set(beto.headers)
        .send({
          productId: reservedProductId,
          branchId: norte.branchId,
          acceptPrivacy: true,
        })
        .expect(404);

      await http()
        .patch(`/api/admin/opticas/${norte.opticaId}`)
        .set(admin)
        .send({ active: true })
        .expect(200);
      await http()
        .get('/api/reservations')
        .set(bearer(seller.token))
        .expect(200);
      await http().get(`/api/public/opticas/${norte.slug}`).expect(200);
    });
  });

  describe('clientes', () => {
    it('lista con teléfono, verificación y número de apartados', async () => {
      const list = await http()
        .get('/api/admin/customers')
        .set(admin)
        .expect(200);
      expect(list.body.total).toBe(2);
      const byEmail = Object.fromEntries(
        (list.body.items as { email: string; reservationCount: number }[]).map(
          (item) => [item.email, item],
        ),
      );
      expect(byEmail['ana@consola.mx']).toMatchObject({
        id: ana.userId,
        name: 'Ana Consola',
        phone: '3330000001',
        emailVerified: true,
        active: true,
        reservationCount: 2,
      });
      expect(byEmail['beto@consola.mx'].reservationCount).toBe(0);
      expect(JSON.stringify(list.body)).not.toContain('passwordHash');
      const search = await http()
        .get('/api/admin/customers?q=beto')
        .set(admin)
        .expect(200);
      expect(search.body.items).toHaveLength(1);
      const byPhone = await http()
        .get('/api/admin/customers?q=3330000001')
        .set(admin)
        .expect(200);
      expect(byPhone.body.items[0].email).toBe('ana@consola.mx');
    });

    it('desactivar a un cliente cierra sus sesiones y le niega la entrada', async () => {
      await http()
        .get('/api/portal/reservations')
        .set(beto.headers)
        .expect(200);
      const off = await http()
        .patch(`/api/admin/customers/${beto.userId}`)
        .set(admin)
        .send({ active: false })
        .expect(200);
      expect(off.body).toMatchObject({ id: beto.userId, active: false });
      await http()
        .get('/api/portal/reservations')
        .set(beto.headers)
        .expect(401);
      const login = await http()
        .post('/api/auth/login')
        .set('X-Session', 'portal')
        .send({ email: beto.email, password: PASSWORD });
      expect(login.status).toBe(403);
      expect(login.body.code).toBe('ACCOUNT_DISABLED');

      await http()
        .patch(`/api/admin/customers/${beto.userId}`)
        .set(admin)
        .send({ active: true })
        .expect(200);
      await http()
        .post('/api/auth/login')
        .set('X-Session', 'portal')
        .send({ email: beto.email, password: PASSWORD })
        .expect(200);
    });

    it('solo se administran cuentas de cliente', async () => {
      await http()
        .patch(`/api/admin/customers/${norte.userId}`)
        .set(admin)
        .send({ active: false })
        .expect(404);
      await http()
        .patch('/api/admin/customers/999999')
        .set(admin)
        .send({ active: false })
        .expect(404);
      await http()
        .patch(`/api/admin/customers/${ana.userId}`)
        .set(admin)
        .send({ active: 'no' })
        .expect(400);
      await http().get('/api/branches').set(bearer(norte.token)).expect(200);
    });
  });

  describe('cobro', () => {
    it('prende y apaga el interruptor y lo recuerda', async () => {
      const initial = await http()
        .get('/api/admin/billing')
        .set(admin)
        .expect(200);
      expect(initial.body.enabled).toBe(true);
      const off = await http()
        .patch('/api/admin/billing')
        .set(admin)
        .send({ enabled: false })
        .expect(200);
      expect(off.body).toMatchObject({
        enabled: false,
        changedBy: 'admin@consola.mx',
      });
      expect(off.body.changedAt).toEqual(expect.any(String));
      const plans = await http().get('/api/billing/plans').expect(200);
      expect(plans.body.billingEnabled).toBe(false);
      await http()
        .patch('/api/admin/billing')
        .set(admin)
        .send({ enabled: 'si' })
        .expect(400);
      const on = await http()
        .patch('/api/admin/billing')
        .set(admin)
        .send({ enabled: true })
        .expect(200);
      expect(on.body.enabled).toBe(true);
      expect(
        (await http().get('/api/admin/billing').set(admin).expect(200)).body
          .enabled,
      ).toBe(true);
    });

    it('dice qué le falta a Conekta y no crea planes sin llave privada', async () => {
      const state = await http()
        .get('/api/admin/billing')
        .set(admin)
        .expect(200);
      expect(state.body.conekta).toEqual({
        privateKey: false,
        publicKey: true,
        simulated: true,
      });
      await http()
        .post('/api/admin/billing/sync-plans')
        .set(bearer(norte.token))
        .expect(403);
      await http().post('/api/admin/billing/sync-plans').set(admin).expect(503);
    });
  });

  describe('negocio', () => {
    const DAY = 86_400_000;

    it('da una cortesía a quien no paga, pero no a quien tiene suscripción', async () => {
      const gift = await registerOptica(
        app,
        'Óptica Cortesía',
        'dueno@cortesia.mx',
      );
      const until = new Date(Date.now() + 60 * DAY).toISOString();
      const granted = await http()
        .patch(`/api/admin/opticas/${gift.opticaId}/subscription`)
        .set(admin)
        .send({ trialEndsAt: until, plan: 'red' })
        .expect(200);
      expect(granted.body.subscription).toMatchObject({
        state: 'trialing',
        plan: 'red',
        accessUntil: until,
      });
      expect(granted.body).toMatchObject({
        ownerEmail: 'dueno@cortesia.mx',
        paid: 0,
        charges: [],
      });
      await http()
        .patch(`/api/admin/opticas/${gift.opticaId}/subscription`)
        .set(admin)
        .send({})
        .expect(400);
      await http()
        .patch(`/api/admin/opticas/${gift.opticaId}/subscription`)
        .set(bearer(gift.token))
        .send({ plan: 'red' })
        .expect(403);
      await http()
        .patch(`/api/admin/opticas/${sur.opticaId}/subscription`)
        .set(admin)
        .send({ plan: 'basico' })
        .expect(409);
      await http()
        .patch('/api/admin/opticas/999999/subscription')
        .set(admin)
        .send({ plan: 'red' })
        .expect(404);
    });

    it('una suscripción pagada aparece en pagos, en el resumen y avisa al administrador', async () => {
      await repo(app, OpticaSubscription).update(
        { opticaId: norte.opticaId },
        { trialEndsAt: new Date(Date.now() - DAY) },
      );
      const expired = await http()
        .get('/api/admin/opticas?state=expired')
        .set(admin)
        .expect(200);
      expect((expired.body.items as { id: number }[]).map((o) => o.id)).toEqual(
        [norte.opticaId],
      );

      await http()
        .post('/api/billing/subscribe')
        .set(bearer(norte.token))
        .send({ plan: 'optica', interval: 'month', tokenId: 'tok_test_4242' })
        .expect(200);

      const charges = await http()
        .get(`/api/admin/charges?opticaId=${norte.opticaId}`)
        .set(admin)
        .expect(200);
      expect(charges.body).toMatchObject({ total: 1, amount: 299 });
      expect(charges.body.items[0]).toMatchObject({
        opticaName: 'Óptica Norte',
        plan: 'optica',
        amount: 299,
      });
      await http()
        .get('/api/admin/charges')
        .set(bearer(norte.token))
        .expect(403);

      const summary = await http()
        .get('/api/admin/summary')
        .set(admin)
        .expect(200);
      expect(summary.body.business).toMatchObject({
        billingEnabled: true,
        mrr: 898,
        revenue: { month: 299, total: 299 },
      });
      expect(summary.body.business.subscriptions.active).toBe(2);
      expect(summary.body.business.months).toHaveLength(12);
      expect(summary.body.business.recentCharges).toHaveLength(1);

      const inbox = await http()
        .get('/api/notifications')
        .set(admin)
        .expect(200);
      const notice = (
        inbox.body.items as { type: string; body: string }[]
      ).find((item) => item.type === 'optica.subscribed');
      expect(notice).toMatchObject({
        refType: 'optica',
        refId: norte.opticaId,
      });
      expect(notice?.body).toContain('Óptica Norte');

      const canceled = await http()
        .post(`/api/admin/opticas/${norte.opticaId}/subscription/cancel`)
        .set(admin)
        .expect(200);
      expect(canceled.body.subscription.state).toBe('canceled');
    });

    it('administra las cuentas del personal', async () => {
      const list = await http()
        .get(`/api/admin/accounts?opticaId=${norte.opticaId}`)
        .set(admin)
        .expect(200);
      expect(list.body.total).toBe(2);
      const account = (list.body.items as { id: number; email: string }[]).find(
        (item) => item.email === 'vende@norte.mx',
      )!;
      expect(account).toMatchObject({
        role: 'seller',
        active: true,
        optica: { id: norte.opticaId, name: 'Óptica Norte' },
      });
      const customers = await http()
        .get('/api/admin/accounts?q=ana@consola.mx')
        .set(admin)
        .expect(200);
      expect(customers.body.total).toBe(0);

      const off = await http()
        .patch(`/api/admin/accounts/${account.id}`)
        .set(admin)
        .send({ active: false })
        .expect(200);
      expect(off.body.active).toBe(false);
      await http().get('/api/branches').set(bearer(seller.token)).expect(401);
      await http()
        .post(`/api/admin/accounts/${account.id}/password-reset`)
        .set(admin)
        .expect(400);
      await http()
        .patch(`/api/admin/accounts/${account.id}`)
        .set(admin)
        .send({ active: true })
        .expect(200);
      await http()
        .post(`/api/admin/accounts/${account.id}/sign-out`)
        .set(admin)
        .expect(204);
      await http()
        .patch(`/api/admin/accounts/${ana.userId}`)
        .set(admin)
        .send({ active: false })
        .expect(404);
      await http()
        .get('/api/admin/accounts')
        .set(bearer(norte.token))
        .expect(403);
    });
  });
});
