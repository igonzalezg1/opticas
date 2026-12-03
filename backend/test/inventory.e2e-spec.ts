import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Stock, StockMovement } from '../src/inventory/stock.entity';
import {
  addStaff,
  bearer,
  createTestApp,
  registerOptica,
  repo,
  TestOptica,
  UserRole,
} from './helpers';

const PIXEL =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const asList = (value: unknown): Record<string, any>[] =>
  value as Record<string, any>[];

describe('Inventario (e2e)', () => {
  let app: INestApplication<App>;
  let owner: TestOptica;
  let other: TestOptica;
  let seller: { token: string };
  let cashier: { token: string };
  let sellerOfBranch: { token: string };
  let secondBranchId: number;
  let imageId: string;
  const http = () => request(app.getHttpServer());

  const newProduct = async (
    body: Record<string, unknown>,
    token = owner.token,
  ) => {
    const res = await http()
      .post('/api/products')
      .set(bearer(token))
      .send({ kind: 'frame', price: 1000, ...body })
      .expect(201);
    return res.body as { id: number } & Record<string, any>;
  };

  beforeAll(async () => {
    app = await createTestApp();
    owner = await registerOptica(app, 'Óptica Uno', 'uno@inv.mx');
    other = await registerOptica(app, 'Óptica Dos', 'dos@inv.mx');
    seller = await addStaff(app, owner, 'vende@inv.mx', UserRole.Seller);
    cashier = await addStaff(app, owner, 'caja@inv.mx', UserRole.Cashier);
    const branch = await http()
      .post('/api/branches')
      .set(bearer(owner.token))
      .send({ name: 'Norte', state: 'JAL', city: 'Zapopan' })
      .expect(201);
    secondBranchId = branch.body.id;
    sellerOfBranch = await addStaff(
      app,
      owner,
      'norte@inv.mx',
      UserRole.Seller,
      secondBranchId,
    );
    const image = await http()
      .post('/api/media')
      .set(bearer(owner.token))
      .send({ data: PIXEL })
      .expect(201);
    imageId = image.body.id;
  });

  afterAll(() => app.close());

  it('el código postal llena el domicilio y la sucursal guarda su punto en el mapa', async () => {
    const { body: zone } = await http()
      .get('/api/catalogs/postal-codes/45100')
      .expect(200);
    expect(zone).toMatchObject({ state: 'JAL', city: 'Zapopan' });
    expect(zone.neighborhoods.length).toBeGreaterThan(0);
    await http().get('/api/catalogs/postal-codes/00000').expect(404);

    const { body: branch } = await http()
      .patch(`/api/branches/${secondBranchId}`)
      .set(bearer(owner.token))
      .send({
        postalCode: zone.postalCode,
        neighborhood: zone.neighborhoods[0],
        latitude: zone.latitude,
        longitude: zone.longitude,
      })
      .expect(200);
    expect(branch).toMatchObject({
      postalCode: '45100',
      latitude: zone.latitude,
      longitude: zone.longitude,
    });
  });

  it('crea productos: el costo solo lo manda y lo ve el dueño', async () => {
    const created = await newProduct({
      name: 'Armazón Ray',
      sku: 'RAY-1',
      barcode: '7501',
      brand: 'Ray',
      cost: 400,
      imageIds: [imageId],
      initialStock: { quantity: 5, minQuantity: 3 },
    });
    expect(created).toMatchObject({
      name: 'Armazón Ray',
      cost: 400,
      published: false,
      images: [{ id: imageId, url: `/api/media/${imageId}` }],
      stock: { quantity: 5, reserved: 0, available: 5, minQuantity: 3 },
      totalQuantity: 5,
    });
    expect(created.branches).toHaveLength(2);

    await http()
      .post('/api/products')
      .set(bearer(seller.token))
      .send({ kind: 'frame', name: 'Con costo', price: 10, cost: 5 })
      .expect(403);
    const bySeller = await newProduct({ name: 'Del vendedor' }, seller.token);
    expect('cost' in bySeller).toBe(false);

    await http()
      .patch(`/api/products/${created.id}`)
      .set(bearer(seller.token))
      .send({ cost: 1 })
      .expect(403);
    const asSeller = await http()
      .get(`/api/products/${created.id}`)
      .set(bearer(seller.token))
      .expect(200);
    expect('cost' in asSeller.body).toBe(false);
    const list = await http()
      .get('/api/products')
      .set(bearer(seller.token))
      .expect(200);
    expect(asList(list.body.items).some((item: object) => 'cost' in item)).toBe(
      false,
    );
    await http()
      .post('/api/products')
      .set(bearer(cashier.token))
      .send({ kind: 'frame', name: 'Caja', price: 10 })
      .expect(403);
  });

  it('el sku es único por óptica y las imágenes deben ser de la óptica', async () => {
    const duplicate = await http()
      .post('/api/products')
      .set(bearer(owner.token))
      .send({ kind: 'frame', name: 'Otro', price: 1, sku: 'RAY-1' })
      .expect(409);
    expect(duplicate.body.code).toBe('SKU_TAKEN');
    await http()
      .post('/api/products')
      .set(bearer(other.token))
      .send({ kind: 'frame', name: 'Otro', price: 1, sku: 'RAY-1' })
      .expect(201);
    await http()
      .post('/api/products')
      .set(bearer(other.token))
      .send({ kind: 'frame', name: 'Robo', price: 1, imageIds: [imageId] })
      .expect(400);
    const target = await newProduct({ name: 'Para editar', sku: 'EDIT-1' });
    const taken = await http()
      .patch(`/api/products/${target.id}`)
      .set(bearer(owner.token))
      .send({ sku: 'RAY-1' })
      .expect(409);
    expect(taken.body.code).toBe('SKU_TAKEN');
    const edited = await http()
      .patch(`/api/products/${target.id}`)
      .set(bearer(seller.token))
      .send({ published: true, price: 1500, brand: '  ' })
      .expect(200);
    expect(edited.body).toMatchObject({
      published: true,
      price: 1500,
      brand: null,
    });
  });

  it('lista con filtros y existencias por sucursal', async () => {
    await newProduct({
      name: 'Sol Aviador',
      kind: 'sunglasses',
      sku: 'SOL-1',
      published: true,
      initialStock: { quantity: 1 },
    });
    await newProduct({ name: 'Inactivo', sku: 'OFF-1', active: false });
    const all = await http()
      .get('/api/products?limit=100')
      .set(bearer(owner.token))
      .expect(200);
    const names = asList(all.body.items).map(
      (item: { name: string }) => item.name,
    );
    expect(names).toContain('Armazón Ray');
    expect(names).not.toContain('Inactivo');
    expect(all.body.total).toBe(all.body.items.length);

    const inactive = await http()
      .get('/api/products?active=false')
      .set(bearer(owner.token))
      .expect(200);
    expect(
      asList(inactive.body.items).map((item: { name: string }) => item.name),
    ).toEqual(['Inactivo']);

    const byQuery = await http()
      .get('/api/products?q=ray')
      .set(bearer(owner.token))
      .expect(200);
    expect(byQuery.body.items[0].name).toBe('Armazón Ray');
    const byBarcode = await http()
      .get('/api/products?q=7501')
      .set(bearer(owner.token))
      .expect(200);
    expect(byBarcode.body.total).toBe(1);
    const sun = await http()
      .get('/api/products?kind=sunglasses&published=true')
      .set(bearer(owner.token))
      .expect(200);
    expect(
      asList(sun.body.items).map((item: { name: string }) => item.name),
    ).toEqual(['Sol Aviador']);
    const north = await http()
      .get(`/api/products?q=ray&branchId=${secondBranchId}`)
      .set(bearer(owner.token))
      .expect(200);
    expect(north.body.items[0]).toMatchObject({
      stock: { branchId: secondBranchId, quantity: 0 },
      totalQuantity: 5,
    });
    await http()
      .get('/api/products?q=%25')
      .set(bearer(owner.token))
      .expect(200)
      .expect((res) => expect(res.body.total).toBe(0));
  });

  it('busca por código de barras o sku exacto', async () => {
    const byBarcode = await http()
      .get('/api/products/lookup?code=7501')
      .set(bearer(owner.token))
      .expect(200);
    expect(byBarcode.body.sku).toBe('RAY-1');
    await http()
      .get('/api/products/lookup?code=SOL-1')
      .set(bearer(seller.token))
      .expect(200);
    await http()
      .get('/api/products/lookup?code=NOEXISTE')
      .set(bearer(owner.token))
      .expect(404);
    await http()
      .get('/api/products/lookup?code=7501')
      .set(bearer(other.token))
      .expect(404);
  });

  it('entradas, salidas, conteos y bitácora', async () => {
    const product = await newProduct({ name: 'Mov', sku: 'MOV-1' });
    const entry = await http()
      .post('/api/inventory/entries')
      .set(bearer(seller.token))
      .send({ productId: product.id, quantity: 10, note: 'Compra' })
      .expect(201);
    expect(entry.body).toMatchObject({ quantity: 10, available: 10 });
    await http()
      .post('/api/inventory/exits')
      .set(bearer(owner.token))
      .send({ productId: product.id, quantity: 1 })
      .expect(400);
    const exit = await http()
      .post('/api/inventory/exits')
      .set(bearer(owner.token))
      .send({ productId: product.id, quantity: 4, note: 'Se rompió' })
      .expect(201);
    expect(exit.body.quantity).toBe(6);
    const short = await http()
      .post('/api/inventory/exits')
      .set(bearer(owner.token))
      .send({ productId: product.id, quantity: 99, note: 'Demasiado' })
      .expect(409);
    expect(short.body.code).toBe('OUT_OF_STOCK');
    const counted = await http()
      .post('/api/inventory/counts')
      .set(bearer(owner.token))
      .send({ productId: product.id, quantity: 8, minQuantity: 2 })
      .expect(201);
    expect(counted.body).toMatchObject({ quantity: 8, minQuantity: 2 });

    const log = await http()
      .get(`/api/inventory/movements?productId=${product.id}`)
      .set(bearer(owner.token))
      .expect(200);
    expect(
      asList(log.body.items).map((m: { type: string; quantity: number }) => [
        m.type,
        m.quantity,
      ]),
    ).toEqual([
      ['adjust', 2],
      ['out', -4],
      ['in', 10],
    ]);
    expect(log.body.items[2]).toMatchObject({
      product: { name: 'Mov' },
      user: { name: 'Personal seller' },
      note: 'Compra',
    });
    const outs = await http()
      .get(`/api/inventory/movements?productId=${product.id}&type=out`)
      .set(bearer(owner.token))
      .expect(200);
    expect(outs.body.total).toBe(1);

    const today = new Date().toISOString().slice(0, 10);
    const inRange = await http()
      .get(
        `/api/inventory/movements?productId=${product.id}&from=${today}&to=${today}`,
      )
      .set(bearer(owner.token))
      .expect(200);
    expect(inRange.body.total).toBe(3);
    const past = await http()
      .get(`/api/inventory/movements?productId=${product.id}&to=2020-01-01`)
      .set(bearer(owner.token))
      .expect(200);
    expect(past.body.total).toBe(0);
    await http()
      .get('/api/inventory/movements?from=ayer')
      .set(bearer(owner.token))
      .expect(400);
  });

  it('un conteo no puede quedar por debajo de lo apartado', async () => {
    const product = await newProduct({
      name: 'Apartada',
      initialStock: { quantity: 2 },
    });
    await repo(app, Stock).update(
      { productId: product.id, branchId: owner.branchId },
      { reserved: 2 },
    );
    await http()
      .post('/api/inventory/counts')
      .set(bearer(owner.token))
      .send({ productId: product.id, quantity: 1 })
      .expect(409);
  });

  it('traspasa entre sucursales en una transacción con el mismo refId', async () => {
    const product = await newProduct({
      name: 'Traspaso',
      sku: 'TR-1',
      initialStock: { quantity: 5 },
    });
    const moved = await http()
      .post('/api/inventory/transfers')
      .set(bearer(owner.token))
      .send({
        productId: product.id,
        fromBranchId: owner.branchId,
        toBranchId: secondBranchId,
        quantity: 3,
      })
      .expect(201);
    expect(moved.body.from.quantity).toBe(2);
    expect(moved.body.to.quantity).toBe(3);
    const log = await repo(app, StockMovement).findBy({
      productId: product.id,
      refType: 'transfer',
    });
    expect(log.map((m) => [m.type, m.quantity]).sort()).toEqual([
      ['transfer_in', 3],
      ['transfer_out', -3],
    ]);
    expect(new Set(log.map((m) => m.refId)).size).toBe(1);
    expect(log[0].refId).toBe(moved.body.refId);

    await http()
      .post('/api/inventory/transfers')
      .set(bearer(owner.token))
      .send({
        productId: product.id,
        fromBranchId: owner.branchId,
        toBranchId: secondBranchId,
        quantity: 50,
      })
      .expect(409);
    const detail = await http()
      .get(`/api/products/${product.id}`)
      .set(bearer(owner.token))
      .expect(200);
    expect(detail.body.totalQuantity).toBe(5);
    await http()
      .post('/api/inventory/transfers')
      .set(bearer(owner.token))
      .send({
        productId: product.id,
        fromBranchId: owner.branchId,
        toBranchId: owner.branchId,
        quantity: 1,
      })
      .expect(400);
    await http()
      .post('/api/inventory/transfers')
      .set(bearer(sellerOfBranch.token))
      .send({
        productId: product.id,
        fromBranchId: owner.branchId,
        toBranchId: secondBranchId,
        quantity: 1,
      })
      .expect(403);
  });

  it('productos por resurtir', async () => {
    const low = await newProduct({
      name: 'Casi agotado',
      sku: 'LOW-1',
      initialStock: { quantity: 2, minQuantity: 2 },
    });
    await newProduct({
      name: 'Sin mínimo',
      initialStock: { quantity: 0 },
    });
    const res = await http()
      .get(`/api/inventory/low-stock?branchId=${owner.branchId}`)
      .set(bearer(cashier.token))
      .expect(200);
    const ids = asList(res.body).map((item: { id: number }) => item.id);
    expect(ids).toContain(low.id);
    expect(
      asList(res.body).every(
        (item: { stock: { minQuantity: number } }) =>
          item.stock.minQuantity > 0,
      ),
    ).toBe(true);
    const flagged = await http()
      .get('/api/products?lowStock=true')
      .set(bearer(owner.token))
      .expect(200);
    expect(
      asList(flagged.body.items).map((item: { id: number }) => item.id),
    ).toContain(low.id);
  });

  it('aísla las ópticas', async () => {
    const mine = await newProduct({
      name: 'Privado',
      initialStock: { quantity: 3 },
    });
    await http()
      .get(`/api/products/${mine.id}`)
      .set(bearer(other.token))
      .expect(404);
    await http()
      .patch(`/api/products/${mine.id}`)
      .set(bearer(other.token))
      .send({ price: 1 })
      .expect(404);
    await http()
      .post('/api/inventory/entries')
      .set(bearer(other.token))
      .send({ productId: mine.id, quantity: 1 })
      .expect(404);
    await http()
      .post('/api/inventory/entries')
      .set(bearer(other.token))
      .send({ productId: mine.id, branchId: owner.branchId, quantity: 1 })
      .expect(404);
    await http()
      .post('/api/inventory/transfers')
      .set(bearer(owner.token))
      .send({
        productId: mine.id,
        fromBranchId: owner.branchId,
        toBranchId: other.branchId,
        quantity: 1,
      })
      .expect(404);
    const list = await http()
      .get('/api/products?q=privado')
      .set(bearer(other.token))
      .expect(200);
    expect(list.body.total).toBe(0);
    const log = await http()
      .get(`/api/inventory/movements?productId=${mine.id}`)
      .set(bearer(other.token))
      .expect(200);
    expect(log.body.total).toBe(0);
    await http().get('/api/products').expect(401);
  });
});
