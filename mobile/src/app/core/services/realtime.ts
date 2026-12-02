import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { RealtimeEvents, RealtimeStatus, RealtimeTicket } from '../models/realtime';
import { API_URL } from '../utils/api-url';
import {
  HEARTBEAT_MS,
  nextAttemptAfterClose,
  parseRealtimeMessage,
  PONG_TIMEOUT_MS,
  reconnectDelay,
  socketUrl,
} from '../utils/realtime';
import { apiClient } from './api-client';
import { ApiError } from './api-error';

export interface SocketLike {
  readyState: number;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  send(data: string): void;
  close(code?: number): void;
}

interface Dependencies {
  fetchTicket: () => Promise<RealtimeTicket>;
  createSocket: (url: string) => SocketLike;
  apiUrl: string;
}

type Handler = (data: unknown) => void;

const SOCKET_OPEN = 1;

/**
 * Una conexión para la sesión del personal. Los eventos se pierden mientras no hay conexión;
 * por eso `resync` avisa cuándo hay que volver a pedir lo que muestra cada pantalla.
 */
export class RealtimeChannel {
  private currentStatus: RealtimeStatus = 'offline';
  private readonly handlers = new Map<string, Set<Handler>>();
  private readonly resyncHandlers = new Set<() => void>();
  private readonly statusHandlers = new Set<() => void>();

  private socket: SocketLike | null = null;
  private generation = 0;
  private attempt = 0;
  private hasSession = false;
  private inForeground = true;
  private blocked = false;
  private everOnline = false;
  private rejectedOnce = false;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly deps: Dependencies) {}

  get status(): RealtimeStatus {
    return this.currentStatus;
  }

  setSession(active: boolean): void {
    if (this.hasSession === active) return;
    this.hasSession = active;
    if (!active) {
      this.everOnline = false;
      this.blocked = false;
      this.attempt = 0;
    }
    this.reconcile();
  }

  setForeground(active: boolean): void {
    if (this.inForeground === active) return;
    this.inForeground = active;
    this.reconcile();
  }

  on(type: string, handler: Handler): () => void {
    const set = this.handlers.get(type) ?? new Set<Handler>();
    set.add(handler);
    this.handlers.set(type, set);
    return () => set.delete(handler);
  }

  onResync(handler: () => void): () => void {
    this.resyncHandlers.add(handler);
    return () => this.resyncHandlers.delete(handler);
  }

  onStatus(handler: () => void): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  private get wanted(): boolean {
    return this.hasSession && this.inForeground;
  }

  private reconcile(): void {
    if (!this.wanted) {
      this.shutdown();
      return;
    }
    if (this.currentStatus === 'offline' && !this.blocked && this.retryTimer === undefined) {
      this.open();
    }
  }

  private setStatus(status: RealtimeStatus): void {
    if (this.currentStatus === status) return;
    this.currentStatus = status;
    this.statusHandlers.forEach((handler) => handler());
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
    this.setStatus('offline');
  }

  private async open(): Promise<void> {
    this.shutdown();
    const generation = this.generation;
    this.setStatus('connecting');
    let ticket: string;
    try {
      ticket = (await this.deps.fetchTicket()).ticket;
    } catch (reason) {
      if (generation !== this.generation) return;
      const status = reason instanceof ApiError ? reason.status : 0;
      if ([401, 402, 403].includes(status)) {
        this.blocked = true;
        this.setStatus('offline');
      } else {
        this.scheduleRetry();
      }
      return;
    }
    if (generation !== this.generation) return;

    const socket = this.deps.createSocket(socketUrl(this.deps.apiUrl, ticket, ''));
    this.socket = socket;
    socket.onmessage = (event) => this.onMessage(generation, event.data);
    socket.onclose = (event) => this.onClose(generation, event.code);
    socket.onerror = () => undefined;
  }

  private onMessage(generation: number, raw: unknown): void {
    if (generation !== this.generation) return;
    clearTimeout(this.pongTimer);
    const frame = parseRealtimeMessage(raw);
    if (!frame) return;
    if (frame.type === 'ready') {
      this.attempt = 0;
      this.rejectedOnce = false;
      this.setStatus('online');
      this.startHeartbeat();
      if (this.everOnline) this.emitResync();
      this.everOnline = true;
    } else if (frame.type === 'resync') {
      this.emitResync();
    } else if (frame.type !== 'pong') {
      this.handlers.get(frame.type)?.forEach((handler) => handler(frame.data));
    }
  }

  private emitResync(): void {
    this.resyncHandlers.forEach((handler) => handler());
  }

  private onClose(generation: number, code: number): void {
    if (generation !== this.generation) return;
    this.socket = null;
    this.stopHeartbeat();
    this.setStatus('offline');
    const next = nextAttemptAfterClose(code, this.attempt);
    this.attempt = next.attempt;
    if (!next.retry) {
      // Un boleto vencido en el camino también cierra con 4401: se prueba una vez más con otro.
      if (!this.rejectedOnce) {
        this.rejectedOnce = true;
        this.setStatus('connecting');
        this.open();
        return;
      }
      this.blocked = true;
      return;
    }
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    if (!this.wanted) return;
    this.setStatus('offline');
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      this.open();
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
    if (socket?.readyState !== SOCKET_OPEN) return;
    socket.send(JSON.stringify({ type: 'ping' }));
    clearTimeout(this.pongTimer);
    this.pongTimer = setTimeout(() => {
      if (this.socket === socket) socket.close(4000);
    }, PONG_TIMEOUT_MS);
  }
}

export const realtime = new RealtimeChannel({
  fetchTicket: () => apiClient.post<RealtimeTicket>('/realtime/ticket'),
  createSocket: (url) => new WebSocket(url) as unknown as SocketLike,
  apiUrl: API_URL,
});

/** Conecta mientras haya sesión y la app esté en primer plano. Se monta una vez en la app. */
export function useRealtimeConnection(loggedIn: boolean): void {
  useEffect(() => {
    realtime.setSession(loggedIn);
    return () => realtime.setSession(false);
  }, [loggedIn]);

  useEffect(() => {
    realtime.setForeground(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (state) =>
      realtime.setForeground(state === 'active')
    );
    return () => subscription.remove();
  }, []);
}

/** Recibe los eventos de un tipo mientras el componente esté montado. */
export function useRealtime<K extends keyof RealtimeEvents>(
  type: K,
  handler: (event: RealtimeEvents[K]) => void
): void {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => realtime.on(type, (data) => latest.current(data as RealtimeEvents[K])), [type]);
}

/** Avisa cuando hay que volver a pedir lo que se muestra: reconexión o evento `resync`. */
export function useRealtimeResync(handler: () => void): void {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => realtime.onResync(() => latest.current()), []);
}

export function useRealtimeStatus(): RealtimeStatus {
  return useSyncExternalStore(
    (listener) => realtime.onStatus(listener),
    () => realtime.status
  );
}
