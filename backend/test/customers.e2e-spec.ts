import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AccountCode } from '../src/auth/account-code.entity';
import {
  DAILY_ATTEMPTS_BEFORE_SLOWDOWN,
  MAX_CODE_ATTEMPTS,
} from '../src/auth/account-codes.service';
import { SIMULATED_CODE } from '../src/common/simulated';
import {
  addStaff,
  bearer,
  createAdminSession,
  createTestApp,
  PASSWORD,
  registerCustomer,
  registerOptica,
  repo,
  TestOptica,
  User,
  UserRole,
} from './helpers';

const COOKIE = 'nitido_portal_session';

describe('Cuentas de cliente y sesiones por tipo de usuario (e2e)', () => {
  let app: INestApplication<App>;
  let optica: TestOptica;
  let admin: Record<string, string>;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    optica = await registerOptica(app, 'Óptica Cuentas', 'dueno@cuentas.mx');
    admin = await createAdminSession(app, 'admin@cuentas.mx');
  });

  afterAll(() => app.close());

  const registerBody = (email: string, extra: object = {}) => ({
    mode: 'customer',
    name: 'Laura Méndez',
    email,
    password: PASSWORD,
    phone: '3311112222',
    acceptTerms: true,
    ...extra,
  });

  describe('registro y verificación', () => {
    it('crea la cuenta sin óptica y entra con el código por correo', async () => {
      const email = 'laura@correo.mx';
      await http()
        .post('/api/auth/register')
        .send(registerBody(email, { phone: '+52 (33) 1111-2222' }))
        .expect(201)
        .expect({ email, pendingApproval: false });
      const stored = await repo(app, User).findOneByOrFail({ email });
      expect(stored).toMatchObject({
        role: UserRole.Customer,
        opticaId: null,
        branchId: null,
        phone: '3311112222',
        approved: true,
      });
      expect(stored.emailVerifiedAt).toBeNull();

      const early = await http()
        .post('/api/auth/login')
        .set('X-Session', 'portal')
        .send({ email, password: PASSWORD })
        .expect(403);
      expect(early.body.code).toBe('EMAIL_NOT_VERIFIED');
      await http()
        .post('/api/auth/verify-email')
        .set('X-Session', 'portal')
        .send({ email, code: '123456' })
        .expect(400);
      await http()
        .post('/api/auth/resend-verification')
        .send({ email })
        .expect(204);

      const verified = await http()
        .post('/api/auth/verify-email')
        .set('X-Session', 'portal')
        .send({ email, code: SIMULATED_CODE })
        .expect(200);
      expect(verified.body.accessToken).toBeUndefined();
      expect(verified.body.user).toMatchObject({
        role: 'customer',
        optica: null,
        branchId: null,
        phone: '3311112222',
        email,
      });
      const cookie = (verified.headers['set-cookie'] as unknown as string[])[0];
      expect(cookie).toContain(`${COOKIE}=`);
      expect(cookie).toContain('HttpOnly');

      const me = await http()
        .get('/api/auth/me')
        .set('X-Session', 'portal')
        .set('Cookie', cookie.split(';')[0])
        .expect(200);
      expect(me.body).toMatchObject({ role: 'customer', optica: null });
      await http()
        .get('/api/auth/me')
        .set('Cookie', cookie.split(';')[0])
        .expect(401);

      const out = await http()
        .post('/api/auth/logout')
        .set('X-Session', 'portal')
        .expect(204);
      expect((out.headers['set-cookie'] as unknown as string[])[0]).toContain(
        `${COOKIE}=;`,
      );

      const login = await http()
        .post('/api/auth/login')
        .set('X-Session', 'portal')
        .send({ email, password: PASSWORD, remember: true })
        .expect(200);
      expect(login.body.user.role).toBe('customer');
    });

    it('valida el teléfono, los términos y los correos repetidos', async () => {
      const email = 'valida@correo.mx';
      await http()
        .post('/api/auth/register')
        .send({ ...registerBody(email), phone: undefined })
        .expect(400);
      await http()
        .post('/api/auth/register')
        .send(registerBody(email, { phone: '12345' }))
        .expect(400);
      await http()
        .post('/api/auth/register')
        .send(registerBody(email, { acceptTerms: false }))
        .expect(400);
      expect(await repo(app, User).countBy({ email })).toBe(0);
      await http()
        .post('/api/auth/register')
        .send(registerBody(email))
        .expect(201);
      await http()
        .post('/api/auth/register')
        .send(registerBody(email))
        .expect(409);
      await http()
        .post('/api/auth/register')
        .send(registerBody('dueno@cuentas.mx'))
        .expect(409);
    });

    it('recuperar contraseña funciona igual para clientes', async () => {
      const email = 'olvido@correo.mx';
      const customer = await registerCustomer(app, 'Olvidadiza', email);
      await repo(app, AccountCode).update(
        { userId: customer.userId },
        { createdAt: new Date(Date.now() - 120_000) },
      );
      await http()
        .post('/api/auth/forgot-password')
        .send({ email })
        .expect(204);
      await http()
        .post('/api/auth/reset-password')
        .send({ email, code: SIMULATED_CODE, password: 'otra-clave-456' })
        .expect(204);
      await http().get('/api/auth/me').set(customer.headers).expect(401);
      await http()
        .post('/api/auth/login')
        .set('X-Session', 'portal')
        .send({ email, password: PASSWORD })
        .expect(401);
      await http()
        .post('/api/auth/login')
        .set('X-Session', 'portal')
        .send({ email, password: 'otra-clave-456' })
        .expect(200);
    });
  });

  describe('códigos de 6 dígitos', () => {
    const wrong = (email: string) =>
      http()
        .post('/api/auth/reset-password')
        .send({ email, code: '123456', password: 'otra-clave-456' });
    const backdate = (userId: number) =>
      repo(app, AccountCode).update(
        { userId },
        { createdAt: new Date(Date.now() - 120_000) },
      );

    it('los intentos simultáneos no pasan del tope y el código queda inservible', async () => {
      const email = 'forzado@correo.mx';
      const customer = await registerCustomer(app, 'Forzada', email);
      await backdate(customer.userId);
      await http()
        .post('/api/auth/forgot-password')
        .send({ email })
        .expect(204);

      const results = await Promise.all(
        Array.from({ length: 12 }, () => wrong(email)),
      );
      expect(results.every((res) => res.status === 400)).toBe(true);
      const code = await repo(app, AccountCode).findOneOrFail({
        where: { userId: customer.userId },
        order: { id: 'DESC' },
      });
      expect(code.attempts).toBe(MAX_CODE_ATTEMPTS);
      expect(code.usedAt).not.toBeNull();
      await http()
        .post('/api/auth/reset-password')
        .send({ email, code: SIMULATED_CODE, password: 'otra-clave-456' })
        .expect(400);
    });

    it('tras muchos intentos en un día ya no se entrega un código nuevo cada minuto', async () => {
      const email = 'insistente@correo.mx';
      const customer = await registerCustomer(app, 'Insistente', email);
      const codes = () =>
        repo(app, AccountCode).countBy({ userId: customer.userId });
      const rounds = DAILY_ATTEMPTS_BEFORE_SLOWDOWN / MAX_CODE_ATTEMPTS;
      for (let round = 0; round < rounds; round++) {
        await backdate(customer.userId);
        await http()
          .post('/api/auth/forgot-password')
          .send({ email })
          .expect(204);
        for (let i = 0; i < MAX_CODE_ATTEMPTS; i++)
          await wrong(email).expect(400);
      }
      const before = await codes();

      await backdate(customer.userId);
      await http()
        .post('/api/auth/forgot-password')
        .send({ email })
        .expect(204);
      expect(await codes()).toBe(before);

      await repo(app, AccountCode).update(
        { userId: customer.userId },
        { createdAt: new Date(Date.now() - 61 * 60_000) },
      );
      await http()
        .post('/api/auth/forgot-password')
        .send({ email })
        .expect(204);
      expect(await codes()).toBe(before + 1);
      await http()
        .post('/api/auth/reset-password')
        .send({ email, code: SIMULATED_CODE, password: 'otra-clave-456' })
        .expect(204);
    });
  });

  describe('cada tipo de usuario entra por su cliente', () => {
    let customerEmail: string;
    let staffEmail: string;

    beforeAll(async () => {
      customerEmail = 'portal-solo@correo.mx';
      await registerCustomer(app, 'Solo Portal', customerEmail);
      staffEmail = 'dueno@cuentas.mx';
    });

    const login = (client: string | null, email: string) => {
      const req = http().post('/api/auth/login');
      if (client) req.set('X-Session', client);
      return req.send({ email, password: PASSWORD });
    };

    it('un cliente no entra al panel, a la consola ni a la app', async () => {
      for (const client of ['panel', 'admin', null]) {
        const res = await login(client, customerEmail).expect(403);
        expect(res.body.code).toBe('WRONG_PORTAL');
        expect(res.body.portal).toBe('portal');
        expect(res.body.message).toContain('portal');
      }
      await login('portal', customerEmail).expect(200);
    });

    it('el personal no entra al portal ni a la consola', async () => {
      for (const client of ['portal', 'admin']) {
        const res = await login(client, staffEmail).expect(403);
        expect(res.body.code).toBe('WRONG_PORTAL');
        expect(res.body.portal).toBe('panel');
      }
      const panel = await login('panel', staffEmail).expect(200);
      expect(panel.body.accessToken).toBeUndefined();
      expect((panel.headers['set-cookie'] as unknown as string[])[0]).toContain(
        'nitido_session=',
      );
      const app_ = await login(null, staffEmail).expect(200);
      expect(app_.body.accessToken).toEqual(expect.any(String));
    });

    it('el administrador solo entra a la consola', async () => {
      for (const client of ['portal', 'panel', null]) {
        const res = await login(client, 'admin@cuentas.mx').expect(403);
        expect(res.body.code).toBe('WRONG_PORTAL');
        expect(res.body.portal).toBe('admin');
      }
      const ok = await login('admin', 'admin@cuentas.mx').expect(200);
      expect(ok.body.user.role).toBe('admin');
    });

    it('verificar el correo en el cliente equivocado no abre sesión', async () => {
      const email = 'equivocado@correo.mx';
      await http()
        .post('/api/auth/register')
        .send(registerBody(email))
        .expect(201);
      const wrong = await http()
        .post('/api/auth/verify-email')
        .set('X-Session', 'panel')
        .send({ email, code: SIMULATED_CODE })
        .expect(403);
      expect(wrong.body.code).toBe('WRONG_PORTAL');
      expect(wrong.headers['set-cookie']).toBeUndefined();
      await login('portal', email).expect(200);
    });

    it('/auth/me respeta el cliente del encabezado', async () => {
      await http()
        .get('/api/auth/me')
        .set(bearer(optica.token))
        .set('X-Session', 'portal')
        .expect(403)
        .expect((res) => expect(res.body.code).toBe('WRONG_PORTAL'));
      await http().get('/api/auth/me').set(bearer(optica.token)).expect(200);
    });

    it('el token de un cliente no sirve en rutas del personal ni al revés', async () => {
      const customer = await registerCustomer(app, 'Cruce', 'cruce@correo.mx');
      for (const path of [
        '/api/branches',
        '/api/reservations',
        '/api/patients',
      ]) {
        await http().get(path).set(customer.headers).expect(403);
      }
      await http().get('/api/admin/summary').set(customer.headers).expect(403);
      await http()
        .get('/api/portal/reservations')
        .set(bearer(optica.token))
        .expect(403);
      const staff = await addStaff(
        app,
        optica,
        'cajero@cuentas.mx',
        UserRole.Cashier,
      );
      await http()
        .get('/api/portal/reservations')
        .set(bearer(staff.token))
        .expect(403);
      await http()
        .get('/api/admin/summary')
        .set(bearer(optica.token))
        .expect(403);
      await http().get('/api/portal/reservations').set(admin).expect(403);
    });
  });

  describe('PATCH /users/me', () => {
    it('el cliente cambia su nombre, teléfono y contraseña', async () => {
      const customer = await registerCustomer(
        app,
        'Cambia Datos',
        'cambia@correo.mx',
      );
      const updated = await http()
        .patch('/api/users/me')
        .set(customer.headers)
        .send({ name: '  Nuevo Nombre ', phone: '+52 33 9999 0000' })
        .expect(200);
      expect(updated.body).toMatchObject({
        name: 'Nuevo Nombre',
        phone: '3399990000',
        role: 'customer',
      });
      await http()
        .patch('/api/users/me')
        .set(customer.headers)
        .send({ phone: '123' })
        .expect(400);
      await http()
        .patch('/api/users/me')
        .set(customer.headers)
        .send({ password: 'otra-clave-789' })
        .expect(400);
      const wrong = await http()
        .patch('/api/users/me')
        .set(customer.headers)
        .send({ password: 'otra-clave-789', currentPassword: 'incorrecta-1' })
        .expect(400);
      expect(wrong.body.code).toBe('WRONG_PASSWORD');
      await http()
        .patch('/api/users/me')
        .set(customer.headers)
        .send({ password: 'otra-clave-789', currentPassword: PASSWORD })
        .expect(200);
      await http().get('/api/auth/me').set(customer.headers).expect(401);
      await http()
        .post('/api/auth/login')
        .set('X-Session', 'portal')
        .send({ email: customer.email, password: 'otra-clave-789' })
        .expect(200);
    });

    it('al personal también se le normaliza el teléfono', async () => {
      const updated = await http()
        .patch('/api/users/me')
        .set(bearer(optica.token))
        .send({ phone: '(33) 4444-5555' })
        .expect(200);
      expect(updated.body.phone).toBe('3344445555');
    });
  });
});
