import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { OpticaSubscription } from '../src/billing/optica-subscription.entity';
import { FollowUp } from '../src/crm/follow-up.entity';
import { Stock, StockMovement } from '../src/inventory/stock.entity';
import { StockService } from '../src/inventory/stock.service';
import { Message } from '../src/notifications/message.entity';
import { Optica } from '../src/opticas/optica.entity';
import { Lead } from '../src/portal/lead.entity';
import { Reservation } from '../src/portal/reservation.entity';
import { ReservationsService } from '../src/portal/reservations.service';
import { Branch } from '../src/branches/branch.entity';
import { SettingsService } from '../src/settings/settings.service';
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

const asList = (value: unknown): Record<string, any>[] =>
  value as Record<string, any>[];

describe('Portal público y apartados (e2e)', () => {
  let app: INestApplication<App>;
  let outbox: { to: string; subject: string; text: string }[];
  let optica: TestOptica;
  let rival: TestOptica;
  let hidden: TestOptica;
  let seller: { token: string };
  let cashier: { token: string };
  let secondBranchId: number;
  let phoneSeq = 0;
  const http = () => request(app.getHttpServer());

  const newPhone = () => `33${String(10_000_000 + ++phoneSeq)}`;

  const publish = async (who: TestOptica, extra: object = {}) =>
    http()
      .patch('/api/optica')
      .set(bearer(who.token))
      .send({ published: true, whatsapp: '3312345678', ...extra })
      .expect(200);

  const newProduct = async (
    who: TestOptica,
    body: Record<string, unknown>,
    quantity = 5,
    branchId = who.branchId,
  ) => {
    const res = await http()
      .post('/api/products')
      .set(bearer(who.token))
      .send({
        kind: 'frame',
        price: 1200,
        published: true,
        initialStock: { branchId, quantity },
        ...body,
      })
      .expect(201);
    return res.body.id as number;
  };

  const newCustomer = (name = 'Ana López') => {
    const phone = newPhone();
    return registerCustomer(app, name, `cliente${phone}@portal.mx`, phone);
  };

  const reserve = (
    customer: TestCustomer,
    productId: number,
    branchId: number,
    extra: object = {},
  ) =>
    http()
      .post('/api/portal/reservations')
      .set(customer.headers)
      .send({ productId, branchId, acceptPrivacy: true, ...extra });

  const mine = (customer: TestCustomer, code: string) =>
    http().get(`/api/portal/reservations/${code}`).set(customer.headers);

  const cancel = (customer: TestCustomer, code: string) =>
    http()
      .post(`/api/portal/reservations/${code}/cancel`)
      .set(customer.headers);

  const stockOf = (productId: number, branchId = optica.branchId) =>
    repo(app, Stock).findOneByOrFail({ productId, branchId });

  const releases = (reservationId: number) =>
    repo(app, StockMovement).countBy({
      type: 'release',
      refType: 'reservation',
      refId: String(reservationId),
    });

  beforeAll(async () => {
    app = await createTestApp();
    outbox = captureMail(app);
    optica = await registerOptica(app, 'Óptica Visión', 'vision@portal.mx');
    rival = await registerOptica(app, 'Óptica Rival', 'rival@portal.mx');
    hidden = await registerOptica(app, 'Óptica Oculta', 'oculta@portal.mx');
    seller = await addStaff(app, optica, 'vende@portal.mx', UserRole.Seller);
    cashier = await addStaff(app, optica, 'caja@portal.mx', UserRole.Cashier);
    await publish(optica, { description: 'La mejor vista' });
    await publish(rival);
    const branch = await http()
      .post('/api/branches')
      .set(bearer(optica.token))
      .send({ name: 'Zapopan', state: 'JAL', city: 'Zapopan' })
      .expect(201);
    secondBranchId = branch.body.id;
    await http()
      .post('/api/branches')
      .set(bearer(rival.token))
      .send({ name: 'Monterrey', state: 'NLE', city: 'Monterrey' })
      .expect(201);
  });

  afterAll(() => app.close());

  describe('lo que se ve en público', () => {
    let visible: number;
    let draft: number;
    let hiddenOpticaProduct: number;

    beforeAll(async () => {
      visible = await newProduct(optica, {
        name: 'Armazón Visible',
        brand: 'Ray',
        gender: 'men',
        price: 900,
        cost: 100,
      });
      draft = await newProduct(optica, {
        name: 'Armazón Borrador',
        published: false,
      });
      hiddenOpticaProduct = await newProduct(hidden, {
        name: 'Armazón Oculto',
      });
      await newProduct(rival, {
        name: 'Armazón Norteño',
        brand: 'Oakley',
        price: 3000,
      });
    });

    it('un producto no publicado o de una óptica no publicada no sale en ninguna ruta', async () => {
      await http().get(`/api/public/products/${draft}`).expect(404);
      await http()
        .get(`/api/public/products/${hiddenOpticaProduct}`)
        .expect(404);
      await http().get(`/api/public/products/${visible}`).expect(200);

      const everything = await http()
        .get('/api/public/products?limit=100')
        .expect(200);
      const names = asList(everything.body.items).map(
        (item: { name: string }) => item.name,
      );
      expect(names).toEqual(
        expect.arrayContaining(['Armazón Visible', 'Armazón Norteño']),
      );
      expect(names).not.toContain('Armazón Borrador');
      expect(names).not.toContain('Armazón Oculto');

      const own = await http()
        .get(`/api/public/opticas/${optica.slug}/products`)
        .expect(200);
      expect(
        asList(own.body.items).map((item: { name: string }) => item.name),
      ).toEqual(['Armazón Visible']);
      await http().get(`/api/public/opticas/${hidden.slug}`).expect(404);
      await http()
        .get(`/api/public/opticas/${hidden.slug}/products`)
        .expect(404);
      await http().get(`/api/public/opticas/${hidden.slug}/brands`).expect(404);
      const directory = await http().get('/api/public/opticas').expect(200);
      expect(
        asList(directory.body.items)
          .map((item: { slug: string }) => item.slug)
          .sort(),
      ).toEqual([optica.slug, rival.slug].sort());

      await http()
        .patch(`/api/products/${visible}`)
        .set(bearer(optica.token))
        .send({ published: false })
        .expect(200);
      await http().get(`/api/public/products/${visible}`).expect(404);
      await http()
        .patch(`/api/products/${visible}`)
        .set(bearer(optica.token))
        .send({ published: true, active: false })
        .expect(200);
      await http().get(`/api/public/products/${visible}`).expect(404);
      await http()
        .patch(`/api/products/${visible}`)
        .set(bearer(optica.token))
        .send({ active: true })
        .expect(200);
    });

    it('una óptica desactivada o sin sucursales activas sale del portal', async () => {
      await repo(app, Optica).update(rival.opticaId, { active: false });
      await http().get(`/api/public/opticas/${rival.slug}`).expect(404);
      await repo(app, Optica).update(rival.opticaId, { active: true });
      await repo(app, Branch).update(
        { opticaId: rival.opticaId },
        { active: false },
      );
      await http().get(`/api/public/opticas/${rival.slug}`).expect(404);
      const search = await http()
        .get('/api/public/products?q=Norteño')
        .expect(200);
      expect(search.body.total).toBe(0);
      await repo(app, Branch).update(
        { opticaId: rival.opticaId },
        { active: true },
      );
      await http().get(`/api/public/opticas/${rival.slug}`).expect(200);
    });

    it('una óptica con la prueba vencida sale del portal y no se le puede apartar', async () => {
      const found = await http()
        .get('/api/public/products?q=Norteño')
        .expect(200);
      const productId = asList(found.body.items)[0].id as number;
      const customer = await newCustomer();
      const subscriptions = repo(app, OpticaSubscription);
      await subscriptions.save({
        opticaId: rival.opticaId,
        trialEndsAt: new Date(Date.now() - 60_000),
      });

      await http().get(`/api/public/opticas/${rival.slug}`).expect(404);
      await http().get(`/api/public/products/${productId}`).expect(404);
      const directory = await http().get('/api/public/opticas').expect(200);
      expect(
        asList(directory.body.items).map((item) => item.slug as string),
      ).not.toContain(rival.slug);
      const locations = await http().get('/api/public/locations').expect(200);
      expect(
        asList(locations.body).map((item) => item.state as string),
      ).not.toContain('NLE');
      await reserve(customer, productId, rival.branchId).expect(404);

      const settings = app.get(SettingsService);
      await settings.setBilling(false, 'pruebas');
      await http().get(`/api/public/opticas/${rival.slug}`).expect(200);
      await settings.setBilling(true, 'pruebas');
      await http().get(`/api/public/opticas/${rival.slug}`).expect(404);

      await subscriptions.save({
        opticaId: rival.opticaId,
        trialEndsAt: new Date(Date.now() + 86_400_000),
      });
      await http().get(`/api/public/opticas/${rival.slug}`).expect(200);
      await http().get(`/api/public/products/${productId}`).expect(200);
    });

    it('directorio, ubicaciones y perfil sin datos privados', async () => {
      const byState = await http()
        .get('/api/public/opticas?state=NLE')
        .expect(200);
      expect(
        asList(byState.body.items).map((item: { slug: string }) => item.slug),
      ).toEqual([rival.slug]);
      const byCity = await http()
        .get('/api/public/opticas?city=zapopan')
        .expect(200);
      expect(byCity.body.items[0]).toMatchObject({
        slug: optica.slug,
        name: 'Óptica Visión',
        description: 'La mejor vista',
        productCount: 1,
      });
      expect(byCity.body.items[0].branches).toHaveLength(2);
      expect(byCity.body.items[0].branches[0]).toEqual(
        expect.objectContaining({
          city: 'Guadalajara',
          state: 'JAL',
          latitude: null,
        }),
      );
      const byName = await http().get('/api/public/opticas?q=vis').expect(200);
      expect(byName.body.total).toBe(1);

      const locations = await http().get('/api/public/locations').expect(200);
      expect(locations.body).toEqual([
        {
          state: 'JAL',
          name: 'Jalisco',
          opticaCount: 2,
          cities: ['Guadalajara', 'Zapopan'],
        },
        {
          state: 'NLE',
          name: 'Nuevo León',
          opticaCount: 1,
          cities: ['Monterrey'],
        },
      ]);

      const profile = await http()
        .get(`/api/public/opticas/${optica.slug}`)
        .expect(200);
      expect(profile.body).toMatchObject({
        whatsapp: '3312345678',
        reservationHours: 48,
      });
      const raw = JSON.stringify([profile.body, byCity.body]);
      expect(raw).not.toContain('joinCode');
      expect(raw).not.toContain('fiscal');
      const product = await http()
        .get(`/api/public/products/${visible}`)
        .expect(200);
      expect(JSON.stringify(product.body)).not.toContain('cost');
    });

    it('catálogo: filtros, orden, marcas y sucursal', async () => {
      await newProduct(optica, {
        name: 'Lente de Sol Caro',
        kind: 'sunglasses',
        brand: 'Gucci',
        price: 5000,
        gender: 'women',
      });
      await newProduct(
        optica,
        { name: 'Solo Zapopan', brand: 'Ray', price: 700 },
        2,
        secondBranchId,
      );
      const base = `/api/public/opticas/${optica.slug}/products`;
      const asc = await http().get(`${base}?sort=price_asc`).expect(200);
      expect(
        asList(asc.body.items).map((item: { price: number }) => item.price),
      ).toEqual([700, 900, 5000]);
      const desc = await http().get(`${base}?sort=price_desc`).expect(200);
      expect(desc.body.items[0].price).toBe(5000);
      const recent = await http().get(base).expect(200);
      expect(recent.body.items[0].name).toBe('Solo Zapopan');
      const filtered = await http()
        .get(
          `${base}?kind=sunglasses&gender=women&brand=gucci&minPrice=4000&maxPrice=6000`,
        )
        .expect(200);
      expect(
        asList(filtered.body.items).map((item: { name: string }) => item.name),
      ).toEqual(['Lente de Sol Caro']);
      const branchOnly = await http()
        .get(`${base}?branchId=${secondBranchId}`)
        .expect(200);
      expect(
        asList(branchOnly.body.items).map(
          (item: { name: string }) => item.name,
        ),
      ).toEqual(['Solo Zapopan']);
      const brands = await http()
        .get(`${base.replace('/products', '/brands')}`)
        .expect(200);
      expect(brands.body).toEqual(['Gucci', 'Ray']);
      const nationwide = await http()
        .get('/api/public/products?state=NLE')
        .expect(200);
      expect(
        asList(nationwide.body.items).map(
          (item: { optica: { slug: string } }) => item.optica.slug,
        ),
      ).toEqual([rival.slug]);
    });

    it('la disponibilidad trae estados y piezas libres sin exponer existencias', async () => {
      const id = await newProduct(optica, { name: 'Estados' }, 5);
      const view = async () => {
        const res = await http().get(`/api/public/products/${id}`).expect(200);
        return res.body as Record<string, any>;
      };
      const first = await view();
      expect(first.availability).toEqual([
        {
          branchId: optica.branchId,
          branchName: 'Matriz',
          status: 'available',
          available: 5,
        },
        {
          branchId: secondBranchId,
          branchName: 'Zapopan',
          status: 'out',
          available: 0,
        },
      ]);
      expect(first.totalAvailable).toBe(5);
      const raw = JSON.stringify(first);
      expect(raw).not.toContain('quantity');
      expect(raw).not.toContain('reserved');
      const stock = app.get(StockService);
      const sell = (quantity: number) =>
        stock.transaction((manager) =>
          stock.remove(
            manager,
            {
              opticaId: optica.opticaId,
              branchId: optica.branchId,
              productId: id,
              quantity,
            },
            'sale',
          ),
        );
      await sell(3);
      const low = await view();
      expect(low.availability[0]).toMatchObject({
        status: 'low',
        available: 2,
      });
      expect(low.totalAvailable).toBe(2);
      await sell(2);
      expect((await view()).availability[0]).toMatchObject({
        status: 'out',
        available: 0,
      });
    });

    it('lo apartado ya no cuenta como disponible y un servicio no lleva piezas', async () => {
      const id = await newProduct(optica, { name: 'Con apartado' }, 4);
      const customer = await newCustomer();
      await reserve(customer, id, optica.branchId).expect(201);
      const detail = await http().get(`/api/public/products/${id}`).expect(200);
      expect(detail.body.availability[0].available).toBe(3);
      const listed = await http()
        .get(`/api/public/opticas/${optica.slug}/products?q=Con apartado`)
        .expect(200);
      expect(listed.body.items[0].totalAvailable).toBe(3);
      const search = await http()
        .get('/api/public/products?q=Con apartado')
        .expect(200);
      expect(search.body.items[0].availability[0].available).toBe(3);
      const service = await http()
        .post('/api/products')
        .set(bearer(optica.token))
        .send({
          kind: 'service',
          name: 'Servicio sin piezas',
          price: 200,
          tracksStock: false,
          published: true,
        })
        .expect(201);
      const view = await http()
        .get(`/api/public/products/${service.body.id}`)
        .expect(200);
      expect(view.body.totalAvailable).toBeNull();
      expect(view.body.availability[0]).toMatchObject({
        status: 'available',
        available: null,
      });
    });
  });

  describe('quién puede apartar', () => {
    it('exige cuenta de cliente: sin sesión 401, con sesión de personal 403', async () => {
      const productId = await newProduct(optica, { name: 'Con cuenta' });
      await http()
        .post('/api/portal/reservations')
        .send({ productId, branchId: optica.branchId, acceptPrivacy: true })
        .expect(401);
      await http()
        .post('/api/portal/reservations')
        .set(bearer(optica.token))
        .send({ productId, branchId: optica.branchId, acceptPrivacy: true })
        .expect(403);
      await http().get('/api/portal/reservations').expect(401);
      await http()
        .get('/api/portal/reservations')
        .set(bearer(seller.token))
        .expect(403);
      await http().post('/api/public/reservations').send({}).expect(404);
      await http().post('/api/public/phone/request').send({}).expect(404);
    });

    it('un cliente no entra a rutas del personal', async () => {
      const customer = await newCustomer();
      await http().get('/api/reservations').set(customer.headers).expect(403);
      await http().get('/api/products').set(customer.headers).expect(403);
      await http().get('/api/branches').set(customer.headers).expect(403);
    });

    it('sin teléfono en la cuenta no se puede apartar', async () => {
      const productId = await newProduct(optica, { name: 'Sin teléfono' });
      const customer = await newCustomer();
      await http()
        .patch('/api/users/me')
        .set(customer.headers)
        .send({ phone: null })
        .expect(200);
      const res = await reserve(customer, productId, optica.branchId).expect(
        400,
      );
      expect(res.body.code).toBe('PHONE_REQUIRED');
    });
  });

  describe('apartados', () => {
    it('aparta una pieza: baja lo disponible, crea prospecto, seguimiento y aviso', async () => {
      const productId = await newProduct(
        optica,
        { name: 'Apartable', price: 1500 },
        5,
      );
      const customer = await newCustomer('Ana López');
      const res = await reserve(customer, productId, optica.branchId, {
        note: 'Paso por la tarde',
      }).expect(201);
      expect(res.body).toMatchObject({
        status: 'pending',
        quantity: 1,
        price: 1500,
        customerName: 'Ana López',
        note: 'Paso por la tarde',
        product: { id: productId, name: 'Apartable' },
        optica: { slug: optica.slug, name: 'Óptica Visión' },
        branch: {
          id: optica.branchId,
          name: 'Matriz',
          timezone: 'America/Mexico_City',
        },
        unreadMessages: 0,
        lastMessage: null,
        appointment: null,
      });
      expect(res.body.code).toMatch(/^AP-[2-9A-HJKMNP-Z]{6}$/);
      const hours =
        (new Date(res.body.expiresAt).getTime() - Date.now()) / 3_600_000;
      expect(hours).toBeGreaterThan(47.9);
      expect(hours).toBeLessThan(48.1);
      expect(JSON.stringify(res.body)).not.toContain(customer.phone);

      expect(await stockOf(productId)).toMatchObject({
        quantity: 5,
        reserved: 1,
      });
      const entity = await repo(app, Reservation).findOneByOrFail({
        code: res.body.code,
      });
      expect(entity).toMatchObject({
        customerUserId: customer.userId,
        customerName: 'Ana López',
        customerPhone: customer.phone,
        customerEmail: customer.email,
      });
      expect(entity.patientId).not.toBeNull();
      const followUp = await repo(app, FollowUp).findOneByOrFail({
        refType: 'reservation',
        refId: entity.id,
      });
      expect(followUp).toMatchObject({
        type: 'reservation',
        status: 'pending',
        patientId: entity.patientId,
      });
      const message = await repo(app, Message).findOneByOrFail({
        to: customer.email,
        channel: 'email',
      });
      expect(message.body).toContain(res.body.code);

      const list = await http()
        .get('/api/portal/reservations')
        .set(customer.headers)
        .expect(200);
      expect(
        asList(list.body).map((item: { code: string }) => item.code),
      ).toEqual([res.body.code]);
      const lookup = await mine(customer, res.body.code).expect(200);
      expect(lookup.body.status).toBe('pending');
      const stranger = await newCustomer('Otra Persona');
      await mine(stranger, res.body.code).expect(404);
      await cancel(stranger, res.body.code).expect(404);
      const empty = await http()
        .get('/api/portal/reservations')
        .set(stranger.headers)
        .expect(200);
      expect(empty.body).toEqual([]);
    });

    it('valida el aviso de privacidad, la sucursal y el producto', async () => {
      const productId = await newProduct(optica, { name: 'Validar' });
      const customer = await newCustomer();
      await reserve(customer, productId, optica.branchId, {
        acceptPrivacy: false,
      }).expect(400);
      await reserve(customer, productId, rival.branchId).expect(404);
      await reserve(customer, 999_999, optica.branchId).expect(404);
      await reserve(customer, productId, optica.branchId, {
        name: 'Otro Nombre',
      }).expect(400);
      const unpublished = await newProduct(optica, {
        name: 'Sin publicar',
        published: false,
      });
      await reserve(customer, unpublished, optica.branchId).expect(404);
      const ofHidden = await newProduct(hidden, { name: 'De la oculta' });
      await reserve(customer, ofHidden, hidden.branchId).expect(404);
      await repo(app, Branch).update(secondBranchId, { active: false });
      await reserve(customer, productId, secondBranchId).expect(404);
      await repo(app, Branch).update(secondBranchId, { active: true });
      const exam = await http()
        .post('/api/products')
        .set(bearer(optica.token))
        .send({
          kind: 'service',
          name: 'Examen',
          price: 300,
          tracksStock: false,
          published: true,
        })
        .expect(201);
      const notReservable = await reserve(
        customer,
        exam.body.id,
        optica.branchId,
      ).expect(400);
      expect(notReservable.body.code).toBe('NOT_RESERVABLE');
    });

    it('no se puede apartar la última pieza dos veces', async () => {
      const productId = await newProduct(optica, { name: 'Última pieza' }, 1);
      const first = await newCustomer();
      const second = await newCustomer();
      await reserve(first, productId, optica.branchId).expect(201);
      const lost = await reserve(second, productId, optica.branchId).expect(
        409,
      );
      expect(lost.body.code).toBe('OUT_OF_STOCK');
      const detail = await http()
        .get(`/api/public/products/${productId}`)
        .expect(200);
      expect(detail.body.availability[0]).toMatchObject({
        status: 'out',
        available: 0,
      });
      expect(await stockOf(productId)).toMatchObject({
        quantity: 1,
        reserved: 1,
      });
    });

    it('vender en mostrador lo agota al instante para el portal', async () => {
      const productId = await newProduct(optica, { name: 'Mostrador' }, 1);
      const stock = app.get(StockService);
      await stock.transaction((manager) =>
        stock.remove(
          manager,
          {
            opticaId: optica.opticaId,
            branchId: optica.branchId,
            productId,
            quantity: 1,
          },
          'sale',
        ),
      );
      const detail = await http()
        .get(`/api/public/products/${productId}`)
        .expect(200);
      expect(detail.body.availability[0].status).toBe('out');
      const customer = await newCustomer();
      const res = await reserve(customer, productId, optica.branchId).expect(
        409,
      );
      expect(res.body.code).toBe('OUT_OF_STOCK');
      expect(await repo(app, Reservation).countBy({ productId })).toBe(0);
    });

    it('limita los apartados activos por cuenta y óptica', async () => {
      const ids = [
        await newProduct(optica, { name: 'Límite 1' }),
        await newProduct(optica, { name: 'Límite 2' }),
        await newProduct(optica, { name: 'Límite 3' }),
      ];
      const customer = await newCustomer();
      const first = await reserve(customer, ids[0], optica.branchId).expect(
        201,
      );
      await reserve(customer, ids[1], optica.branchId).expect(201);
      const blocked = await reserve(customer, ids[2], optica.branchId).expect(
        409,
      );
      expect(blocked.body.code).toBe('RESERVATION_LIMIT');
      expect(await stockOf(ids[2])).toMatchObject({ reserved: 0 });
      const other = await newCustomer();
      await reserve(other, ids[2], optica.branchId).expect(201);

      const sameNumber = await registerCustomer(
        app,
        'Misma Línea',
        'misma-linea@portal.mx',
        customer.phone,
      );
      const ofRival = await newProduct(rival, { name: 'Del rival' });
      await reserve(customer, ofRival, rival.branchId).expect(201);
      const ownLimit = await newProduct(optica, { name: 'Misma línea' });
      await reserve(sameNumber, ownLimit, optica.branchId).expect(201);

      await cancel(customer, first.body.code).expect(200);
      await reserve(customer, ids[2], optica.branchId).expect(201);
      const again = await reserve(customer, ids[0], optica.branchId).expect(
        409,
      );
      expect(again.body.code).toBe('RESERVATION_LIMIT');
    });

    it('el límite aguanta apartados simultáneos de la misma cuenta', async () => {
      const ids = await Promise.all(
        [1, 2, 3, 4].map((n) =>
          newProduct(optica, { name: `Simultáneo ${n}` }),
        ),
      );
      const customer = await newCustomer();
      const results = await Promise.all(
        ids.map((id) => reserve(customer, id, optica.branchId)),
      );
      expect(results.filter((res) => res.status === 201)).toHaveLength(2);
      expect(results.filter((res) => res.status === 409)).toHaveLength(2);
    });

    it('cancelar, rechazar y vencer liberan la pieza exactamente una vez', async () => {
      const productId = await newProduct(optica, { name: 'Liberar' }, 4);
      const customer = await newCustomer();
      const made = async () => {
        const res = await reserve(customer, productId, optica.branchId).expect(
          201,
        );
        return repo(app, Reservation).findOneByOrFail({ code: res.body.code });
      };
      const followUpOf = (id: number) =>
        repo(app, FollowUp).findOneByOrFail({
          refType: 'reservation',
          refId: id,
        });

      const toCancel = await made();
      const cancelled = await cancel(customer, toCancel.code).expect(200);
      expect(cancelled.body.status).toBe('cancelled');
      await cancel(customer, toCancel.code).expect(409);
      expect(await releases(toCancel.id)).toBe(1);
      expect((await followUpOf(toCancel.id)).status).toBe('done');

      const toReject = await made();
      const rejected = await http()
        .post(`/api/reservations/${toReject.id}/reject`)
        .set(bearer(seller.token))
        .send({ reason: 'La pieza está dañada' })
        .expect(200);
      expect(rejected.body).toMatchObject({
        status: 'rejected',
        rejectReason: 'La pieza está dañada',
      });
      await http()
        .post(`/api/reservations/${toReject.id}/reject`)
        .set(bearer(seller.token))
        .send({ reason: 'Otra vez' })
        .expect(409);
      await cancel(customer, toReject.code).expect(409);
      expect(await releases(toReject.id)).toBe(1);
      expect((await followUpOf(toReject.id)).status).toBe('done');
      const [rejection] = await mailsTo(
        outbox,
        customer.email,
        'Apartado rechazado',
      );
      expect(rejection.text).toContain('La pieza está dañada');

      const toExpire = await made();
      await repo(app, Reservation).update(toExpire.id, {
        expiresAt: new Date(Date.now() - 60_000),
      });
      const service = app.get(ReservationsService);
      const sweeps = await Promise.all([
        service.expireDue(),
        service.expireDue(),
      ]);
      expect(sweeps.reduce((sum, count) => sum + count, 0)).toBe(1);
      expect(await service.expireDue()).toBe(0);
      expect(await releases(toExpire.id)).toBe(1);
      expect((await followUpOf(toExpire.id)).status).toBe('pending');
      expect(
        (await repo(app, Reservation).findOneByOrFail({ id: toExpire.id }))
          .status,
      ).toBe('expired');
      await cancel(customer, toExpire.code).expect(409);
      expect(await releases(toExpire.id)).toBe(1);
      expect(await stockOf(productId)).toMatchObject({
        quantity: 4,
        reserved: 0,
      });
    });

    it('lo vencido no se ve como activo aunque el barrido no haya corrido', async () => {
      const productId = await newProduct(optica, {
        name: 'Vencido en lectura',
      });
      const customer = await newCustomer();
      const res = await reserve(customer, productId, optica.branchId).expect(
        201,
      );
      const entity = await repo(app, Reservation).findOneByOrFail({
        code: res.body.code,
      });
      await repo(app, Reservation).update(entity.id, {
        expiresAt: new Date(Date.now() - 60_000),
      });
      const pending = await http()
        .get(`/api/reservations?status=pending&q=${res.body.code}`)
        .set(bearer(seller.token))
        .expect(200);
      expect(pending.body.total).toBe(0);
      const expired = await http()
        .get(`/api/reservations?status=expired&q=${res.body.code}`)
        .set(bearer(seller.token))
        .expect(200);
      expect(expired.body.items[0].status).toBe('expired');
      const status = await mine(customer, res.body.code).expect(200);
      expect(status.body.status).toBe('expired');
      const confirm = await http()
        .post(`/api/reservations/${entity.id}/confirm`)
        .set(bearer(seller.token))
        .expect(409);
      expect(confirm.body.code).toBe('RESERVATION_CLOSED');
      expect(await releases(entity.id)).toBe(1);
    });
  });

  describe('bandeja del personal', () => {
    let reservationId: number;
    let code: string;
    let customer: TestCustomer;

    beforeAll(async () => {
      const productId = await newProduct(
        optica,
        { name: 'Bandeja', sku: 'BAN-1' },
        5,
      );
      customer = await newCustomer('Carlos Pérez');
      const res = await reserve(customer, productId, optica.branchId).expect(
        201,
      );
      code = res.body.code;
      reservationId = (await repo(app, Reservation).findOneByOrFail({ code }))
        .id;
    });

    it('lista, filtra, resume y da el detalle con enlace de WhatsApp', async () => {
      const byCode = await http()
        .get(`/api/reservations?q=${code.toLowerCase()}`)
        .set(bearer(cashier.token))
        .expect(200);
      expect(byCode.body.items).toHaveLength(1);
      expect(byCode.body.items[0]).toMatchObject({
        id: reservationId,
        customerName: 'Carlos Pérez',
        customerPhone: customer.phone,
        customer: {
          userId: customer.userId,
          name: 'Carlos Pérez',
          phone: customer.phone,
          email: customer.email,
        },
        product: { name: 'Bandeja', sku: 'BAN-1' },
        branch: { name: 'Matriz' },
        unreadMessages: 0,
        lastMessage: null,
        appointment: null,
      });
      const byName = await http()
        .get('/api/reservations?q=carlos')
        .set(bearer(seller.token))
        .expect(200);
      expect(byName.body.total).toBe(1);
      const byPhone = await http()
        .get(`/api/reservations?q=${customer.phone}`)
        .set(bearer(seller.token))
        .expect(200);
      expect(byPhone.body.total).toBeGreaterThanOrEqual(1);
      const other = await http()
        .get(`/api/reservations?branchId=${secondBranchId}`)
        .set(bearer(optica.token))
        .expect(200);
      expect(other.body.total).toBe(0);

      const summary = await http()
        .get('/api/reservations/summary')
        .set(bearer(seller.token))
        .expect(200);
      expect(summary.body.counts.pending).toBeGreaterThanOrEqual(1);
      expect(summary.body.counts).toEqual(
        expect.objectContaining({ confirmed: 0, rejected: 1, fulfilled: 0 }),
      );
      expect(summary.body.expiringSoon).toBe(0);
      expect(summary.body.unreadMessages).toBe(0);

      const detail = await http()
        .get(`/api/reservations/${reservationId}`)
        .set(bearer(seller.token))
        .expect(200);
      expect(detail.body.whatsappLink).toMatch(
        new RegExp(`^https://wa.me/52${customer.phone}\\?text=`),
      );
      expect(decodeURIComponent(detail.body.whatsappLink)).toContain(code);
    });

    it('confirma, alarga y avisa al cliente', async () => {
      await http()
        .post(`/api/reservations/${reservationId}/confirm`)
        .set(bearer(cashier.token))
        .expect(403);
      const confirmed = await http()
        .post(`/api/reservations/${reservationId}/confirm`)
        .set(bearer(seller.token))
        .expect(200);
      expect(confirmed.body.status).toBe('confirmed');
      expect(confirmed.body.confirmedAt).not.toBeNull();
      await http()
        .post(`/api/reservations/${reservationId}/confirm`)
        .set(bearer(seller.token))
        .expect(409);
      const confirmations = await mailsTo(
        outbox,
        customer.email,
        'Apartado confirmado',
      );
      expect(confirmations).toHaveLength(1);
      expect(confirmations[0].text).toContain(code);

      const before = new Date(confirmed.body.expiresAt).getTime();
      const extended = await http()
        .post(`/api/reservations/${reservationId}/extend`)
        .set(bearer(seller.token))
        .send({ hours: 24 })
        .expect(200);
      expect(new Date(extended.body.expiresAt).getTime() - before).toBe(
        24 * 3_600_000,
      );
      await http()
        .post(`/api/reservations/${reservationId}/extend`)
        .set(bearer(seller.token))
        .send({ hours: 0 })
        .expect(400);
      const soon = await repo(app, Reservation).findOneByOrFail({
        id: reservationId,
      });
      await repo(app, Reservation).update(soon.id, {
        expiresAt: new Date(Date.now() + 3_600_000),
      });
      const summary = await http()
        .get('/api/reservations/summary')
        .set(bearer(seller.token))
        .expect(200);
      expect(summary.body.expiringSoon).toBe(1);
      await http()
        .post(`/api/reservations/${reservationId}/reject`)
        .set(bearer(seller.token))
        .send({ reason: 'ok' })
        .expect(400);
    });

    it('no deja extender ni confirmar lo que ya se cerró', async () => {
      await http()
        .post(`/api/reservations/${reservationId}/reject`)
        .set(bearer(seller.token))
        .send({ reason: 'Ya no hay armazón' })
        .expect(200);
      await http()
        .post(`/api/reservations/${reservationId}/extend`)
        .set(bearer(seller.token))
        .send({ hours: 5 })
        .expect(409);
    });

    it('aísla las ópticas', async () => {
      await http()
        .get(`/api/reservations/${reservationId}`)
        .set(bearer(rival.token))
        .expect(404);
      await http()
        .post(`/api/reservations/${reservationId}/confirm`)
        .set(bearer(rival.token))
        .expect(404);
      await http()
        .post(`/api/reservations/${reservationId}/reject`)
        .set(bearer(rival.token))
        .send({ reason: 'No es tuyo' })
        .expect(404);
      await http()
        .post(`/api/reservations/${reservationId}/extend`)
        .set(bearer(rival.token))
        .send({ hours: 5 })
        .expect(404);
      const list = await http()
        .get('/api/reservations')
        .set(bearer(rival.token))
        .expect(200);
      expect(list.body.total).toBe(1);
      await http().get('/api/reservations').expect(401);
    });
  });

  describe('contactos sin apartar', () => {
    it('guarda el contacto, el prospecto y su seguimiento', async () => {
      const productId = await newProduct(optica, {
        name: 'Por el que preguntó',
      });
      const phone = newPhone();
      await http()
        .post('/api/public/leads')
        .send({
          opticaSlug: optica.slug,
          productId,
          name: 'Luis Gómez',
          phone,
          message: 'Tienen en azul?',
          acceptPrivacy: true,
        })
        .expect(201);
      await http()
        .post('/api/public/leads')
        .send({
          opticaSlug: optica.slug,
          name: 'Luis',
          phone,
          acceptPrivacy: false,
        })
        .expect(400);
      await http()
        .post('/api/public/leads')
        .send({
          opticaSlug: hidden.slug,
          name: 'Luis',
          phone,
          acceptPrivacy: true,
        })
        .expect(404);
      await http()
        .post('/api/public/leads')
        .send({
          opticaSlug: optica.slug,
          branchId: rival.branchId,
          name: 'Luis',
          phone,
          acceptPrivacy: true,
        })
        .expect(404);
      await http()
        .post('/api/public/leads')
        .send({
          opticaSlug: optica.slug,
          name: 'Luis',
          phone: '12',
          acceptPrivacy: true,
        })
        .expect(400);
      const lead = await repo(app, Lead).findOneByOrFail({ phone });
      expect(lead).toMatchObject({
        opticaId: optica.opticaId,
        productId,
        status: 'new',
      });
      const followUp = await repo(app, FollowUp).findOneByOrFail({
        refType: 'lead',
        refId: lead.id,
      });
      expect(followUp.type).toBe('portal_lead');

      const list = await http()
        .get('/api/leads?status=new')
        .set(bearer(seller.token))
        .expect(200);
      expect(list.body.items[0]).toMatchObject({
        name: 'Luis Gómez',
        product: { id: productId },
      });
      await http()
        .patch(`/api/leads/${lead.id}`)
        .set(bearer(cashier.token))
        .send({ status: 'contacted' })
        .expect(403);
      const updated = await http()
        .patch(`/api/leads/${lead.id}`)
        .set(bearer(seller.token))
        .send({ status: 'contacted' })
        .expect(200);
      expect(updated.body.status).toBe('contacted');
      await http()
        .patch(`/api/leads/${lead.id}`)
        .set(bearer(seller.token))
        .send({ status: 'otro' })
        .expect(400);
      const closed = await http()
        .get('/api/leads?status=new')
        .set(bearer(seller.token))
        .expect(200);
      expect(
        asList(closed.body.items).find(
          (item: { id: number }) => item.id === lead.id,
        ),
      ).toBeUndefined();
      await http()
        .patch(`/api/leads/${lead.id}`)
        .set(bearer(rival.token))
        .send({ status: 'closed' })
        .expect(404);
      const rivalList = await http()
        .get('/api/leads')
        .set(bearer(rival.token))
        .expect(200);
      expect(rivalList.body.total).toBe(0);
    });
  });
});
