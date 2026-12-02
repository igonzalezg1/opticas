import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { SIMULATED_CODE } from '../src/common/simulated';
import { configureApp } from '../src/main';
import { User, UserRole } from '../src/users/user.entity';

export const PASSWORD = 'clave-segura-123';

export interface TestOptica {
  token: string;
  opticaId: number;
  slug: string;
  userId: number;
  branchId: number;
}

/** Levanta el API completo contra la base de pruebas (se borra en cada corrida). */
export async function createTestApp(): Promise<INestApplication<App>> {
  // Los límites por IP estorban: todo sale de la misma IP.
  jest.spyOn(ThrottlerGuard.prototype, 'canActivate').mockResolvedValue(true);
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>({
    bodyParser: false,
  });
  configureApp(app);
  await app.init();
  return app;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Registra una óptica nueva con su dueño ya verificado y regresa su sesión. */
export async function registerOptica(
  app: INestApplication<App>,
  name: string,
  email: string,
): Promise<TestOptica> {
  const http = request(app.getHttpServer());
  await http
    .post('/api/auth/register')
    .send({
      mode: 'create_optica',
      name: `Dueño de ${name}`,
      email,
      password: PASSWORD,
      opticaName: name,
      state: 'JAL',
      city: 'Guadalajara',
      acceptTerms: true,
    })
    .expect(201);
  const verified = await http
    .post('/api/auth/verify-email')
    .send({ email, code: SIMULATED_CODE })
    .expect(200);
  const token = verified.body.accessToken as string;
  const branches = await http
    .get('/api/branches')
    .set(bearer(token))
    .expect(200);
  return {
    token,
    opticaId: verified.body.user.optica.id,
    slug: verified.body.user.optica.slug,
    userId: verified.body.user.id,
    branchId: branches.body[0].id,
  };
}

/** Da de alta a alguien del personal con ese rol y regresa su token. */
export async function addStaff(
  app: INestApplication<App>,
  owner: TestOptica,
  email: string,
  role: UserRole,
  branchId: number | null = null,
): Promise<{ token: string; id: number }> {
  const http = request(app.getHttpServer());
  const created = await http
    .post('/api/optica/staff')
    .set(bearer(owner.token))
    .send({ name: `Personal ${role}`, email, role, branchId })
    .expect(201);
  await http
    .post('/api/auth/reset-password')
    .send({ email, code: SIMULATED_CODE, password: PASSWORD })
    .expect(204);
  const login = await http
    .post('/api/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  return { token: login.body.accessToken as string, id: created.body.id };
}

export interface TestCustomer {
  /** Cookie de sesión y encabezado del portal: se mandan en cada petición. */
  headers: Record<string, string>;
  userId: number;
  email: string;
  phone: string;
  name: string;
}

const cookieOf = (response: request.Response): string =>
  (response.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

/** Registra un cliente del portal, confirma su correo y regresa su sesión. */
export async function registerCustomer(
  app: INestApplication<App>,
  name: string,
  email: string,
  phone = '3312345678',
): Promise<TestCustomer> {
  const http = request(app.getHttpServer());
  await http
    .post('/api/auth/register')
    .send({
      mode: 'customer',
      name,
      email,
      password: PASSWORD,
      phone,
      acceptTerms: true,
    })
    .expect(201);
  const verified = await http
    .post('/api/auth/verify-email')
    .set('X-Session', 'portal')
    .send({ email, code: SIMULATED_CODE })
    .expect(200);
  return {
    headers: { 'X-Session': 'portal', Cookie: cookieOf(verified) },
    userId: verified.body.user.id as number,
    email,
    phone,
    name,
  };
}

/** Crea al administrador de la plataforma y regresa los encabezados de su sesión web. */
export async function createAdminSession(
  app: INestApplication<App>,
  email: string,
): Promise<Record<string, string>> {
  const users = app.get(DataSource).getRepository(User);
  await users.save(
    users.create({
      name: 'Administrador',
      email,
      passwordHash: await bcrypt.hash(PASSWORD, 4),
      role: UserRole.Admin,
      emailVerifiedAt: new Date(),
    }),
  );
  const login = await request(app.getHttpServer())
    .post('/api/auth/login')
    .set('X-Session', 'admin')
    .send({ email, password: PASSWORD })
    .expect(200);
  return { 'X-Session': 'admin', Cookie: cookieOf(login) };
}

export const repo = <T extends object>(
  app: INestApplication<App>,
  entity: new () => T,
) => app.get(DataSource).getRepository(entity);

export { User, UserRole };
