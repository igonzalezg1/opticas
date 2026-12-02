import { UserNotification } from '../models/inbox';
import { RealtimeMessage } from '../models/realtime';

export const RECONNECT_MIN_MS = 1_000;
export const RECONNECT_MAX_MS = 30_000;
export const CONFLICT_MIN_ATTEMPT = 5;
export const HEARTBEAT_MS = 25_000;
export const PONG_TIMEOUT_MS = 10_000;
export const FALLBACK_POLL_MS = 60_000;
export const REFETCH_DEBOUNCE_MS = 300;

export const CLOSE_INVALID_SESSION = 4401;
export const CLOSE_TOO_MANY_CONNECTIONS = 4409;

/** Espera exponencial de 1 s a 30 s con ±20 % de azar; `random` va de 0 a 1. */
export function reconnectDelay(attempt: number, random = Math.random()): number {
  const base = Math.min(RECONNECT_MAX_MS, RECONNECT_MIN_MS * 2 ** Math.max(0, attempt));
  return Math.round(base * (0.8 + random * 0.4));
}

/** Dirección del WebSocket a partir de `apiUrl`, que puede ser relativa (`/api`) o absoluta. */
export function socketUrl(apiUrl: string, ticket: string, origin: string): string {
  const absolute = /^https?:\/\//.test(apiUrl) ? apiUrl : `${origin}${apiUrl}`;
  const base = absolute.replace(/\/+$/, '').replace(/^http/, 'ws');
  return `${base}/realtime?ticket=${encodeURIComponent(ticket)}`;
}

export function parseRealtimeMessage(raw: unknown): RealtimeMessage | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { type, data } = parsed as { type?: unknown; data?: unknown };
    return typeof type === 'string' ? { type, data } : null;
  } catch {
    return null;
  }
}

/** Después de qué cierre se vuelve a intentar y con qué intento de espera. */
export function nextAttemptAfterClose(
  code: number,
  attempt: number,
): { retry: boolean; attempt: number } {
  if (code === CLOSE_INVALID_SESSION) return { retry: false, attempt };
  if (code === CLOSE_TOO_MANY_CONNECTIONS) {
    return { retry: true, attempt: Math.max(attempt, CONFLICT_MIN_ATTEMPT) };
  }
  return { retry: true, attempt };
}

/** Notificación nueva (o actualizada, si ya estaba) al principio de la lista. */
export function applyCreated(
  list: UserNotification[],
  incoming: UserNotification,
): UserNotification[] {
  return [incoming, ...list.filter((item) => item.id !== incoming.id)];
}

export function applyRead(
  list: UserNotification[],
  id: number,
  readAt: string,
): UserNotification[] {
  return list.map((item) => (item.id === id && !item.readAt ? { ...item, readAt } : item));
}

export function applyAllRead(list: UserNotification[], readAt: string): UserNotification[] {
  return list.map((item) => (item.readAt ? item : { ...item, readAt }));
}

/** Suma la página recién llegada sin repetir ids ya cargados. */
export function appendPage(list: UserNotification[], page: UserNotification[]): UserNotification[] {
  const seen = new Set(list.map((item) => item.id));
  return [...list, ...page.filter((item) => !seen.has(item.id))];
}
