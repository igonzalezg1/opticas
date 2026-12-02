import { HttpErrorResponse } from '@angular/common/http';
import { effect, inject, Injectable, Signal, signal, untracked } from '@angular/core';
import { filter, map, Observable, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { RealtimeEvents, RealtimeStatus, RealtimeTicket } from '../models/realtime';
import {
  HEARTBEAT_MS,
  nextAttemptAfterClose,
  parseRealtimeMessage,
  PONG_TIMEOUT_MS,
  reconnectDelay,
  socketUrl,
} from '../utils/realtime';
import { AdminAuth } from './admin-auth';
import { ApiClient, SessionKind } from './api-client';
import { Auth } from './auth';
import { CustomerAuth } from './customer-auth';
import { SessionAuth } from './session-auth';

const KINDS: SessionKind[] = ['panel', 'portal', 'admin'];

interface Frame {
  type: string;
  data: unknown;
}

class Channel {
  readonly status = signal<RealtimeStatus>('offline');
  readonly listeners = signal(0);
  readonly frames = new Subject<Frame>();
  readonly resyncs = new Subject<void>();

  private socket: WebSocket | null = null;
  private generation = 0;
  private attempt = 0;
  private blocked = false;
  private wanted = false;
  private everOnline = false;
  private rejectedOnce = false;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly client: ApiClient) {}

  setWanted(wanted: boolean): void {
    this.wanted = wanted;
    if (wanted) {
      if (this.status() === 'offline' && !this.blocked && this.retryTimer === undefined) {
        void this.open();
      }
    } else {
      this.blocked = false;
      this.everOnline = false;
      this.attempt = 0;
      this.shutdown();
    }
  }

  retryNow(): void {
    if (!this.wanted || this.blocked || this.status() !== 'offline') return;
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    void this.open();
  }

  verify(): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.ping();
  }

  private shutdown(): void {
    this.generation++;
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    this.stopHeartbeat();
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onclose = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.close();
    }
    this.status.set('offline');
  }

  private async open(): Promise<void> {
    this.shutdown();
    const generation = this.generation;
    this.status.set('connecting');
    let ticket: string;
    try {
      ticket = (await this.client.post<RealtimeTicket>('/realtime/ticket')).ticket;
    } catch (reason) {
      if (generation !== this.generation) return;
      const status = reason instanceof HttpErrorResponse ? reason.status : 0;
      if ([401, 402, 403].includes(status)) {
        this.blocked = true;
        this.status.set('offline');
      } else {
        this.scheduleRetry();
      }
      return;
    }
    if (generation !== this.generation) return;

    const socket = new WebSocket(socketUrl(environment.apiUrl, ticket, location.origin));
    this.socket = socket;
    socket.onmessage = (event) => this.onMessage(generation, event.data);
    socket.onclose = (event) => this.onClose(generation, event.code);
  }

  private onMessage(generation: number, raw: unknown): void {
    if (generation !== this.generation) return;
    clearTimeout(this.pongTimer);
    const frame = parseRealtimeMessage(raw);
    if (!frame) return;
    if (frame.type === 'ready') {
      this.attempt = 0;
      this.rejectedOnce = false;
      this.status.set('online');
      this.startHeartbeat();
      if (this.everOnline) this.resyncs.next();
      this.everOnline = true;
    } else if (frame.type === 'resync') {
      this.resyncs.next();
    } else if (frame.type !== 'pong') {
      this.frames.next(frame);
    }
  }

  private onClose(generation: number, code: number): void {
    if (generation !== this.generation) return;
    this.socket = null;
    this.stopHeartbeat();
    this.status.set('offline');
    const next = nextAttemptAfterClose(code, this.attempt);
    this.attempt = next.attempt;
    if (!next.retry) {
      // Un boleto vencido en el camino también cierra con 4401: se prueba una vez más con otro.
      if (!this.rejectedOnce) {
        this.rejectedOnce = true;
        this.status.set('connecting');
        void this.open();
        return;
      }
      this.blocked = true;
      return;
    }
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    if (!this.wanted) return;
    this.status.set('offline');
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      void this.open();
    }, reconnectDelay(this.attempt++));
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => this.ping(), HEARTBEAT_MS);
  }

  private stopHeartbeat(): void {
    clearInterval(this.heartbeatTimer);
    clearTimeout(this.pongTimer);
    this.heartbeatTimer = undefined;
    this.pongTimer = undefined;
  }

  private ping(): void {
    const socket = this.socket;
    if (socket?.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: 'ping' }));
    clearTimeout(this.pongTimer);
    this.pongTimer = setTimeout(() => {
      if (this.socket === socket) socket.close(4000);
    }, PONG_TIMEOUT_MS);
  }
}

/**
 * Tiempo real por WebSocket: una conexión por tipo de sesión, abierta mientras haya sesión y
 * alguien suscrito. Los eventos se pierden mientras no hay conexión; por eso `resync` avisa
 * cuándo hay que volver a pedir lo que muestra la pantalla.
 */
@Injectable({ providedIn: 'root' })
export class Realtime {
  private readonly channels: Record<SessionKind, Channel>;

  constructor() {
    const api = inject(ApiClient);
    const sessions: Record<SessionKind, SessionAuth> = {
      panel: inject(Auth),
      portal: inject(CustomerAuth),
      admin: inject(AdminAuth),
    };
    this.channels = {
      panel: new Channel(api.withSession('panel')),
      portal: new Channel(api.withSession('portal')),
      admin: new Channel(api.withSession('admin')),
    };
    for (const kind of KINDS) {
      const channel = this.channels[kind];
      const session = sessions[kind];
      effect(() => {
        const wanted = session.isLoggedIn() && channel.listeners() > 0;
        untracked(() => channel.setWanted(wanted));
      });
    }
    window.addEventListener('online', () => this.retryAll());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.retryAll();
    });
  }

  on<K extends keyof RealtimeEvents>(kind: SessionKind, type: K): Observable<RealtimeEvents[K]>;
  on<T>(kind: SessionKind, type: string): Observable<T>;
  on(kind: SessionKind, type: string): Observable<unknown> {
    const channel = this.channels[kind];
    return this.track(
      channel,
      channel.frames.pipe(
        filter((frame) => frame.type === type),
        map((frame) => frame.data),
      ),
    );
  }

  resync(kind: SessionKind): Observable<void> {
    const channel = this.channels[kind];
    return this.track(channel, channel.resyncs);
  }

  status(kind: SessionKind): Signal<RealtimeStatus> {
    return this.channels[kind].status.asReadonly();
  }

  private track<T>(channel: Channel, source: Observable<T>): Observable<T> {
    return new Observable<T>((subscriber) => {
      channel.listeners.update((count) => count + 1);
      const subscription = source.subscribe(subscriber);
      return () => {
        subscription.unsubscribe();
        channel.listeners.update((count) => count - 1);
      };
    });
  }

  private retryAll(): void {
    for (const kind of KINDS) {
      const channel = this.channels[kind];
      channel.retryNow();
      channel.verify();
    }
  }
}
