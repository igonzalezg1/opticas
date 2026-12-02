import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Client } from 'pg';
import {
  DataSource,
  EntityManager,
  EntitySubscriberInterface,
  TransactionCommitEvent,
  TransactionRollbackEvent,
} from 'typeorm';
import type { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import type { BusMessage, RealtimeEvent, RealtimeType } from './events';
import { RealtimeHub } from './realtime-hub.service';

const CHANNEL = 'nitido_realtime';
/** `pg_notify` rechaza cargas de 8000 bytes o más. */
const MAX_PAYLOAD_BYTES = 7500;
const RECONNECT_MIN_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;
const PENDING_KEY = 'afterCommitTasks';

type Task = () => Promise<void>;

/**
 * Lleva los eventos a los sockets de todas las instancias con `LISTEN`/`NOTIFY` de PostgreSQL.
 * Lo que se origina dentro de una transacción se publica hasta que ésta confirma.
 */
@Injectable()
export class RealtimeService
  implements EntitySubscriberInterface, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(RealtimeService.name);
  private listener?: Client;
  private destroyed = false;
  private retryMs = RECONNECT_MIN_MS;
  private retryTimer?: NodeJS.Timeout;
  private readonly inFlight = new Set<Promise<void>>();

  constructor(
    @InjectDataSource() private readonly data: DataSource,
    private readonly hub: RealtimeHub,
  ) {
    this.data.subscribers.push(this);
  }

  async onModuleInit(): Promise<void> {
    await this.listen();
  }

  async onModuleDestroy(): Promise<void> {
    this.destroyed = true;
    clearTimeout(this.retryTimer);
    await Promise.allSettled([...this.inFlight]);
    const listener = this.listener;
    this.listener = undefined;
    await listener?.end().catch(() => undefined);
  }

  publish<T extends RealtimeType>(
    event: RealtimeEvent<T>,
    manager?: EntityManager,
  ): void {
    this.afterCommit(manager, () => this.send(event));
  }

  /** Corre `task` cuando confirma la transacción de `manager`; sin transacción, de inmediato. */
  afterCommit(manager: EntityManager | undefined, task: Task): void {
    const runner = manager?.queryRunner;
    if (runner?.isTransactionActive) {
      const pending = (runner.data[PENDING_KEY] ??= []) as Task[];
      pending.push(task);
      return;
    }
    this.run(task);
  }

  afterTransactionCommit(event: TransactionCommitEvent): void {
    if (event.queryRunner.isTransactionActive) return;
    const pending = event.queryRunner.data[PENDING_KEY] as Task[] | undefined;
    if (!pending?.length) return;
    delete event.queryRunner.data[PENDING_KEY];
    // Sin esperarlas: cada tarea necesita su propia conexión y la transacción aún no la libera.
    for (const task of pending) this.run(task);
  }

  afterTransactionRollback(event: TransactionRollbackEvent): void {
    if (!event.queryRunner.isTransactionActive) {
      delete event.queryRunner.data[PENDING_KEY];
    }
  }

  private run(task: Task): void {
    const running: Promise<void> = task()
      .catch((error: unknown) =>
        this.logger.error(`Tiempo real: ${String(error)}`),
      )
      .finally(() => this.inFlight.delete(running));
    this.inFlight.add(running);
  }

  private async send(event: RealtimeEvent): Promise<void> {
    const message: BusMessage = {
      type: event.type,
      data: event.data,
      audience: Array.isArray(event.audience)
        ? event.audience
        : [event.audience],
    };
    const payload = JSON.stringify(message);
    if (Buffer.byteLength(payload) > MAX_PAYLOAD_BYTES) {
      this.logger.error(
        `El evento ${event.type} pesa demasiado para NOTIFY y se descartó`,
      );
      return;
    }
    await this.data.query('SELECT pg_notify($1, $2)', [CHANNEL, payload]);
  }

  private async listen(): Promise<void> {
    const options = this.data.options as PostgresConnectionOptions;
    const client = new Client({
      host: options.host,
      port: options.port,
      user: options.username,
      password: options.password,
      database: options.database,
    });
    client.on('notification', ({ payload }) => this.receive(payload));
    client.on('error', (error) => {
      this.logger.warn(`Canal de tiempo real: ${error.message}`);
      this.reconnect(client);
    });
    client.on('end', () => this.reconnect(client));
    try {
      await client.connect();
      await client.query(`LISTEN ${CHANNEL}`);
    } catch (error) {
      this.logger.error(`No se pudo escuchar el canal: ${String(error)}`);
      client.removeAllListeners();
      client.on('error', () => undefined);
      void client.end().catch(() => undefined);
      this.scheduleReconnect();
      return;
    }
    const recovering = this.retryMs > RECONNECT_MIN_MS;
    this.listener = client;
    this.retryMs = RECONNECT_MIN_MS;
    if (recovering) this.hub.broadcast('resync', {});
  }

  private reconnect(client: Client): void {
    if (this.destroyed || this.listener !== client) return;
    this.listener = undefined;
    client.removeAllListeners();
    client.on('error', () => undefined);
    void client.end().catch(() => undefined);
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.destroyed) return;
    this.retryTimer = setTimeout(() => {
      void this.listen();
    }, this.retryMs);
    this.retryTimer.unref();
    this.retryMs = Math.min(this.retryMs * 2, RECONNECT_MAX_MS);
  }

  private receive(payload: string | undefined): void {
    if (!payload) return;
    try {
      this.hub.deliver(JSON.parse(payload) as BusMessage);
    } catch (error) {
      this.logger.error(`Evento ilegible: ${String(error)}`);
    }
  }
}
