import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Optica } from '../src/opticas/optica.entity';
import {
  addStaff,
  bearer,
  captureMail,
  createTestApp,
  mailsTo,
  PASSWORD,
  registerCustomer,
  registerOptica,
  repo,
  TestOptica,
  User,
  UserRole,
} from './helpers';

describe('Eliminar la cuenta (e2e)', () => {
  let app: INestApplication<App>;
  let optica: TestOptica;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    optica = await registerOptica(app, 'Óptica Adiós', 'dueno@adios.mx');
  });

  afterAll(() => app.close());

  it('pide sesión y la contraseña correcta', async () => {
    await http().post('/api/users/me/delete').expect(401);
    const res = await http()
      .post('/api/users/me/delete')
      .set(bearer(optica.token))
      .send({ password: 'otra-clave-000' })
      .expect(400);
    expect(res.body.code).toBe('WRONG_PASSWORD');
    await http().get('/api/auth/me').set(bearer(optica.token)).expect(200);
  });

  it('el personal pierde su acceso y sus datos de contacto, pero la óptica sigue', async () => {
    const seller = await addStaff(
      app,
      optica,
      'vende@adios.mx',
      UserRole.Seller,
    );
    const res = await http()
      .post('/api/users/me/delete')
      .set(bearer(seller.token))
      .send({ password: PASSWORD })
      .expect(200);
    expect(res.body).toEqual({ closedOptica: false });

    await http().get('/api/auth/me').set(bearer(seller.token)).expect(401);
    await http()
      .post('/api/auth/login')
      .send({ email: 'vende@adios.mx', password: PASSWORD })
      .expect(401);
    const row = await repo(app, User).findOneByOrFail({ id: seller.id });
    expect(row.email).toBe(`eliminada-${seller.id}@cuenta-eliminada.invalid`);
    expect(row.phone).toBeNull();
    expect(row.active).toBe(false);
    expect(row.name).toBe('Personal seller');
    await http().get('/api/auth/me').set(bearer(optica.token)).expect(200);
  });

  it('el cliente del portal se borra por completo', async () => {
    const customer = await registerCustomer(
      app,
      'Clienta Fugaz',
      'clienta@adios.mx',
    );
    await http()
      .post('/api/users/me/delete')
      .set(customer.headers)
      .send({ password: PASSWORD })
      .expect(200);
    expect(await repo(app, User).existsBy({ id: customer.userId })).toBe(false);
  });

  it('con otro dueño activo, la óptica sigue abierta', async () => {
    const partner = await addStaff(
      app,
      optica,
      'socio@adios.mx',
      UserRole.Owner,
    );
    const res = await http()
      .post('/api/users/me/delete')
      .set(bearer(partner.token))
      .send({ password: PASSWORD })
      .expect(200);
    expect(res.body).toEqual({ closedOptica: false });
    await http().get('/api/auth/me').set(bearer(optica.token)).expect(200);
  });

  it('el único dueño cierra la óptica, deja fuera a su personal y avisa por correo', async () => {
    const cashier = await addStaff(
      app,
      optica,
      'caja@adios.mx',
      UserRole.Cashier,
    );
    const outbox = captureMail(app);
    const res = await http()
      .post('/api/users/me/delete')
      .set(bearer(optica.token))
      .send({ password: PASSWORD })
      .expect(200);
    expect(res.body).toEqual({ closedOptica: true });

    await http().get('/api/auth/me').set(bearer(optica.token)).expect(401);
    await http().get('/api/auth/me').set(bearer(cashier.token)).expect(401);
    const row = await repo(app, Optica).findOneByOrFail({
      id: optica.opticaId,
    });
    expect(row.active).toBe(false);
    expect(row.closedAt).toBeInstanceOf(Date);
    const [mail] = await mailsTo(outbox, 'dueno@adios.mx', 'fue eliminada');
    expect(mail.text).toContain('quedó cerrada');
  });
});
