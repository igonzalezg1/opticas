import { Logger } from '@nestjs/common';
import { OnGatewayConnection, WebSocketGateway } from '@nestjs/websockets';
import type { IncomingMessage } from 'node:http';
import type { WebSocket } from 'ws';
import { CLOSE_UNAUTHORIZED, RealtimeHub } from './realtime-hub.service';
import type { RealtimeClient } from './realtime-hub.service';
import { RealtimeTicketsService } from './realtime-tickets.service';

const MAX_MESSAGE_BYTES = 1024;

@WebSocketGateway({ path: '/api/realtime', maxPayload: 4096 })
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly tickets: RealtimeTicketsService,
    private readonly hub: RealtimeHub,
  ) {}

  async handleConnection(
    socket: WebSocket,
    request: IncomingMessage,
  ): Promise<void> {
    socket.on('error', () => undefined);
    const ticket = new URL(
      request.url ?? '',
      'http://localhost',
    ).searchParams.get('ticket');
    let user: Awaited<ReturnType<RealtimeTicketsService['redeem']>> = null;
    try {
      user = ticket ? await this.tickets.redeem(ticket) : null;
    } catch (error) {
      this.logger.error(`No se pudo validar el boleto: ${String(error)}`);
    }
    if (!user) {
      socket.close(CLOSE_UNAUTHORIZED, 'Boleto no válido');
      return;
    }
    if (socket.readyState !== socket.OPEN) return;

    const client: RealtimeClient = {
      socket,
      userId: user.id,
      sessionVersion: user.sessionVersion,
      role: user.role,
      opticaId: user.opticaId,
      branchId: user.branchId,
      connectedAt: Date.now(),
      alive: true,
    };
    socket.on('pong', () => {
      client.alive = true;
    });
    socket.on('message', (raw: Buffer) => {
      client.alive = true;
      if (raw.length > MAX_MESSAGE_BYTES) return;
      try {
        const message = JSON.parse(raw.toString()) as { type?: unknown };
        if (message.type === 'ping') {
          socket.send(JSON.stringify({ type: 'pong', data: {} }));
        }
      } catch {
        return;
      }
    });
    socket.on('close', () => this.hub.remove(client));
    this.hub.add(client);
    socket.send(JSON.stringify({ type: 'ready', data: {} }));
  }
}
