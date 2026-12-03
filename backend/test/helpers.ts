import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { AppModule } from '../src/app.module';
import { SIMULATED_CODE } from '../src/common/simulated';
import { MailQueueService } from '../src/mail/mail-queue.service';
import type { MailMessage } from '../src/mail/mail.service';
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

/** Guarda cada correo que el API encola a partir de este momento. */
export function captureMail(app: INestApplication<App>): MailMessage[] {
  const outbox: MailMessage[] = [];
  const queue = app.get(MailQueueService);
  const enqueue = queue.enqueue.bind(queue);
  jest.spyOn(queue, 'enqueue').mockImplementation((message, expiresAt) => {
    outbox.push(message);
    return enqueue(message, expiresAt);
  });
  return outbox;
}

/** Los correos de la campanita salen al confirmar la transacción, sin que la petición los espere. */
export async function mailsTo(
  outbox: MailMessage[],
  to: string,
  subject: string,
  atLeast = 1,
  timeoutMs = 2000,
): Promise<MailMessage[]> {
  const matching = () =>
    outbox.filter((mail) => mail.to === to && mail.subject.includes(subject));
  const deadline = Date.now() + timeoutMs;
  while (matching().length < atLeast && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return matching();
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

/** Da de alta a alguien del personal con ese rol y regresa su token; sin sucursal queda en la primera. */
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
    .send({
      name: `Personal ${role}`,
      email,
      role,
      branchId: role === UserRole.Owner ? null : (branchId ?? owner.branchId),
    })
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

export const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export const TINY_PDF_BASE64 = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 10 10]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF',
).toString('base64');

/** Sube un archivo de prueba como personal de la óptica y regresa su id. */
export async function uploadTestFile(
  app: INestApplication<App>,
  token: string,
  name = 'receta.png',
  data = TINY_PNG_BASE64,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/api/files')
    .set(bearer(token))
    .send({ name, data })
    .expect(201);
  return res.body.id as string;
}

const listening = new WeakMap<object, number>();

/** Hace que el app escuche en un puerto libre (hace falta para abrir WebSockets reales). */
export async function listen(app: INestApplication<App>): Promise<number> {
  const known = listening.get(app);
  if (known) return known;
  await app.listen(0, '127.0.0.1');
  const address = (app.getHttpServer() as Server).address() as AddressInfo;
  listening.set(app, address.port);
  return address.port;
}

export interface RealtimeMessage {
  type: string;
  data: any;
}

/** Cliente WebSocket de pruebas: guarda lo que llega y deja esperar eventos concretos. */
export class TestSocket {
  readonly received: RealtimeMessage[] = [];
  closedWith: { code: number; reason: string } | null = null;
  private readonly watchers: (() => void)[] = [];

  constructor(readonly socket: WebSocket) {
    socket.on('message', (raw: Buffer) => {
      this.received.push(JSON.parse(raw.toString()) as RealtimeMessage);
      this.watchers.splice(0).forEach((notify) => notify());
    });
    socket.on('close', (code: number, reason: Buffer) => {
      this.closedWith = { code, reason: reason.toString() };
      this.watchers.splice(0).forEach((notify) => notify());
    });
    socket.on('error', () => undefined);
  }

  private take(
    type: string,
    match: (data: any) => boolean,
  ): RealtimeMessage | undefined {
    const index = this.received.findIndex(
      (message) => message.type === type && match(message.data),
    );
    return index === -1 ? undefined : this.received.splice(index, 1)[0];
  }

  /** Espera el siguiente evento de ese tipo (y que cumpla `match`) y lo consume. */
  async waitFor(
    type: string,
    match: (data: any) => boolean = () => true,
    timeoutMs = 4000,
  ): Promise<any> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const found = this.take(type, match);
      if (found) return found.data;
      if (this.closedWith) {
        throw new Error(
          `El socket se cerró (${this.closedWith.code}) esperando ${type}`,
        );
      }
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`No llegó ${type} a tiempo`);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.watchers.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  /** Falla si en `ms` llega un evento de ese tipo que cumpla `match`. */
  async expectNone(
    type: string,
    match: (data: any) => boolean = () => true,
    ms = 400,
  ): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
    if (this.received.some((m) => m.type === type && match(m.data))) {
      throw new Error(`Llegó ${type} y no debía`);
    }
  }

  waitForClose(timeoutMs = 4000): Promise<{ code: number; reason: string }> {
    return new Promise((resolve, reject) => {
      if (this.closedWith) return resolve(this.closedWith);
      const timer = setTimeout(
        () => reject(new Error('El socket no se cerró')),
        timeoutMs,
      );
      this.socket.once('close', () => {
        clearTimeout(timer);
        resolve(this.closedWith as { code: number; reason: string });
      });
    });
  }

  send(message: object): void {
    this.socket.send(JSON.stringify(message));
  }

  close(): void {
    this.socket.close();
  }
}

/** Pide un boleto con la sesión dada (`bearer(token)` o los encabezados de un cliente). */
export async function requestTicket(
  app: INestApplication<App>,
  session: Record<string, string>,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/api/realtime/ticket')
    .set(session)
    .expect(200);
  return res.body.ticket as string;
}

/** Abre el socket con ese boleto sin esperar a que el servidor lo acepte. */
export async function openRealtime(
  app: INestApplication<App>,
  ticket: string,
): Promise<TestSocket> {
  const port = await listen(app);
  const socket = new WebSocket(
    `ws://127.0.0.1:${port}/api/realtime?ticket=${encodeURIComponent(ticket)}`,
  );
  return new TestSocket(socket);
}

/** Pide un boleto, se conecta y espera el `ready` del servidor. */
export async function connectRealtime(
  app: INestApplication<App>,
  session: Record<string, string>,
): Promise<TestSocket> {
  const socket = await openRealtime(app, await requestTicket(app, session));
  await socket.waitFor('ready');
  return socket;
}
