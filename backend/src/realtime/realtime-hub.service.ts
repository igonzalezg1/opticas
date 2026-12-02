import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { WebSocket } from 'ws';
import { canSignIn, User, UserRole } from '../users/user.entity';
import type { Audience, BusMessage } from './events';

export const CLOSE_UNAUTHORIZED = 4401;
export const CLOSE_REPLACED = 4409;
const MAX_CONNECTIONS_PER_USER = 5;
const DEFAULT_HEARTBEAT_MS = 30_000;

export interface RealtimeClient {
  socket: WebSocket;
  userId: number;
  sessionVersion: number;
  role: UserRole;
  opticaId: number | null;
  branchId: number | null;
  connectedAt: number;
  alive: boolean;
}

const matches = (client: RealtimeClient, audience: Audience): boolean => {
  switch (audience.kind) {
    case 'user':
      return client.userId === audience.userId;
    case 'admin':
      return client.role === UserRole.Admin;
    case 'optica':
      return (
        client.opticaId === audience.opticaId &&
        client.role !== UserRole.Customer &&
        (!audience.roles?.length || audience.roles.includes(client.role)) &&
        (client.branchId === null ||
          audience.branchId == null ||
          client.branchId === audience.branchId)
      );
  }
};

/** Sockets abiertos de esta instancia y los latidos que sacan a los que ya no contestan. */
@Injectable()
export class RealtimeHub implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeHub.name);
  private readonly clients = new Set<RealtimeClient>();
  private timer?: NodeJS.Timeout;
  private readonly heartbeatMs: number;

  constructor(
    @InjectDataSource() private readonly data: DataSource,
    config: ConfigService,
  ) {
    this.heartbeatMs =
      Number(config.get<string>('REALTIME_HEARTBEAT_MS')) ||
      DEFAULT_HEARTBEAT_MS;
  }

  onModuleInit(): void {
    this.timer = setInterval(() => {
      this.beat().catch((error: unknown) =>
        this.logger.error(`Latido de tiempo real: ${String(error)}`),
      );
    }, this.heartbeatMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
    for (const client of this.clients) client.socket.terminate();
    this.clients.clear();
  }

  get size(): number {
    return this.clients.size;
  }

  add(client: RealtimeClient): void {
    const own = [...this.clients]
      .filter((item) => item.userId === client.userId)
      .sort((a, b) => a.connectedAt - b.connectedAt);
    while (own.length >= MAX_CONNECTIONS_PER_USER) {
      const oldest = own.shift() as RealtimeClient;
      oldest.socket.close(CLOSE_REPLACED, 'Demasiadas conexiones');
      this.clients.delete(oldest);
    }
    this.clients.add(client);
  }

  remove(client: RealtimeClient): void {
    this.clients.delete(client);
  }

  deliver(message: BusMessage): void {
    const payload = JSON.stringify({ type: message.type, data: message.data });
    for (const client of this.clients) {
      if (client.socket.readyState !== client.socket.OPEN) continue;
      if (message.audience.some((audience) => matches(client, audience))) {
        client.socket.send(payload);
      }
    }
  }

  broadcast(type: string, data: object): void {
    const payload = JSON.stringify({ type, data });
    for (const client of this.clients) {
      if (client.socket.readyState === client.socket.OPEN) {
        client.socket.send(payload);
      }
    }
  }

  private async beat(): Promise<void> {
    for (const client of this.clients) {
      if (!client.alive) {
        client.socket.terminate();
        this.clients.delete(client);
        continue;
      }
      client.alive = false;
      client.socket.ping();
    }
    await this.dropRevoked();
  }

  /** Quien se desactivó o cerró sus sesiones deja de recibir sin esperar a que se reconecte. */
  private async dropRevoked(): Promise<void> {
    const ids = [...new Set([...this.clients].map((client) => client.userId))];
    if (!ids.length) return;
    const users = await this.data
      .getRepository(User)
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.optica', 'optica')
      .where('user.id IN (:...ids)', { ids })
      .getMany();
    const versions = new Map(
      users
        .filter((user) => canSignIn(user))
        .map((user) => [user.id, user.sessionVersion]),
    );
    for (const client of [...this.clients]) {
      if (versions.get(client.userId) === client.sessionVersion) continue;
      client.socket.close(CLOSE_UNAUTHORIZED, 'Sesión no válida');
      this.clients.delete(client);
    }
  }
}
