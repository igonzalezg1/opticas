import { ChatMessage, ReservationStatus } from '../models/portal';

export const CHAT_MAX_LENGTH = 1000;
export const CHAT_POLL_MS = 5_000;
export const INBOX_POLL_MS = 30_000;
const CHAT_GRACE_DAYS = 7;

/** Mensaje del chat, con el estado de su envío cuando todavía no lo confirma el API. */
export interface ChatEntry extends ChatMessage {
  delivery: 'sent' | 'sending' | 'failed';
}

export interface ChatDay {
  key: string;
  startsAt: string;
  entries: ChatEntry[];
}

export const isSendable = (text: string) => {
  const length = text.trim().length;
  return length >= 1 && length <= CHAT_MAX_LENGTH;
};

export function toEntry(message: ChatMessage): ChatEntry {
  return { ...message, delivery: 'sent' };
}

/** Id del último mensaje confirmado por el API; 0 si todavía no hay ninguno. */
export function lastServerId(entries: ChatEntry[]): number {
  return entries.reduce(
    (last, entry) => (entry.delivery === 'sent' ? Math.max(last, entry.id) : last),
    0,
  );
}

/** Une lo que llegó con lo que ya había: sin repetidos, por id, y los envíos pendientes al final. */
export function mergeMessages(current: ChatEntry[], incoming: ChatMessage[]): ChatEntry[] {
  const byId = new Map<number, ChatEntry>();
  for (const entry of current) if (entry.delivery === 'sent') byId.set(entry.id, entry);
  for (const message of incoming) byId.set(message.id, toEntry(message));
  const confirmed = [...byId.values()].sort((a, b) => a.id - b.id);
  const unsent = current.filter((entry) => entry.delivery !== 'sent');
  return [...confirmed, ...unsent];
}

/** Día calendario ("2026-12-03") de un instante en la zona de la sucursal. */
export function localDay(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function groupByDay(entries: ChatEntry[], timeZone: string): ChatDay[] {
  const days: ChatDay[] = [];
  for (const entry of entries) {
    const key = localDay(entry.createdAt, timeZone);
    const last = days[days.length - 1];
    if (last?.key === key) last.entries.push(entry);
    else days.push({ key, startsAt: entry.createdAt, entries: [entry] });
  }
  return days;
}

export function previewMessage(body: string, max = 90): string {
  const text = body.replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

const ACTIVE: ReservationStatus[] = ['pending', 'confirmed'];

/** El chat acepta mensajes hasta 7 días después de resolverse el apartado. */
export function isChatClosed(
  reservation: { status: ReservationStatus; expiresAt: string; resolvedAt: string | null },
  now: number,
): boolean {
  const active = ACTIVE.includes(reservation.status);
  if (active && new Date(reservation.expiresAt).getTime() > now) return false;
  const resolvedAt = active
    ? reservation.expiresAt
    : (reservation.resolvedAt ?? reservation.expiresAt);
  return now - new Date(resolvedAt).getTime() > CHAT_GRACE_DAYS * 86_400_000;
}

/** Con mensajes sin leer o por confirmar, el apartado va primero; el resto conserva su orden. */
export function sortByAttention<T extends { status: ReservationStatus; unreadMessages: number }>(
  items: T[],
): T[] {
  const rank = (item: T) => (item.status === 'pending' || item.unreadMessages > 0 ? 0 : 1);
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => rank(a.item) - rank(b.item) || a.index - b.index)
    .map(({ item }) => item);
}
