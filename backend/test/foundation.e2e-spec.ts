import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  addStaff,
  bearer,
  createTestApp,
  registerOptica,
  TestOptica,
  UserRole,
} from './helpers';

describe('Base: óptica, sucursales, personal e imágenes (e2e)', () => {
  let app: INestApplication<App>;
  let optica: TestOptica;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    optica = await registerOptica(app, 'Óptica Vista Clara', 'dueno@vista.mx');
  });

  afterAll(() => app.close());

  it('el registro crea la óptica con su slug y su primera sucursal', async () => {
    expect(optica.slug).toBe('optica-vista-clara');
    const branches = await http()
      .get('/api/branches')
      .set(bearer(optica.token))
      .expect(200);
    expect(branches.body).toHaveLength(1);
    expect(branches.body[0]).toMatchObject({
      name: 'Matriz',
      state: 'JAL',
      city: 'Guadalajara',
      timezone: 'America/Mexico_City',
    });
  });

  it('una sucursal toma la zona horaria de su estado', async () => {
    const created = await http()
      .post('/api/branches')
      .set(bearer(optica.token))
      .send({ name: 'Tijuana Centro', state: 'BCN', city: 'Tijuana' })
      .expect(201);
    expect(created.body.timezone).toBe('America/Tijuana');
  });

  it('solo el dueño cambia el perfil; el personal entra con su rol', async () => {
    const seller = await addStaff(
      app,
      optica,
      'vende@vista.mx',
      UserRole.Seller,
      optica.branchId,
    );
    await http()
      .patch('/api/optica')
      .set(bearer(seller.token))
      .send({ published: true })
      .expect(403);
    const updated = await http()
      .patch('/api/optica')
      .set(bearer(optica.token))
      .send({ published: true, whatsapp: '3312345678', reservationHours: 72 })
      .expect(200);
    expect(updated.body).toMatchObject({
      published: true,
      reservationHours: 72,
    });
    const options = await http()
      .get('/api/staff-options')
      .set(bearer(seller.token))
      .expect(200);
    expect(
      (options.body as { role: string }[]).map((item) => item.role).sort(),
    ).toEqual(['owner', 'seller']);
  });

  it('guarda una imagen y la sirve sin sesión', async () => {
    const pixel =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const stored = await http()
      .post('/api/media')
      .set(bearer(optica.token))
      .send({ data: `data:image/png;base64,${pixel}` })
      .expect(201);
    const image = await http()
      .get((stored.body as { url: string }).url)
      .expect(200);
    expect(image.headers['content-type']).toContain('image/webp');
  });

  it('la suscripción de prueba se paga con el Conekta simulado', async () => {
    const catalog = await http().get('/api/billing/plans').expect(200);
    expect(catalog.body).toMatchObject({
      billingEnabled: true,
      simulated: true,
    });
    const status = await http()
      .post('/api/billing/subscribe')
      .set(bearer(optica.token))
      .send({ plan: 'basico', interval: 'month', tokenId: 'tok_test_4242' })
      .expect(200);
    expect(status.body.card).toMatchObject({ last4: '4242' });
    await http()
      .post('/api/billing/card')
      .set(bearer(optica.token))
      .send({ tokenId: 'tok_test_declined' })
      .expect((res) => expect(res.status).toBeGreaterThanOrEqual(400));
  });
});
