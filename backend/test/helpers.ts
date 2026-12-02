import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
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

export const repo = <T extends object>(
  app: INestApplication<App>,
  entity: new () => T,
) => app.get(DataSource).getRepository(entity);

export { User, UserRole };
