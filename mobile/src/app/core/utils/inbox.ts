import { NotificationTarget, UserNotification } from '../models/inbox';

type Kind = 'panel' | 'portal' | 'admin';

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

function panelTarget(item: UserNotification): NotificationTarget {
  const reservationId = num(item.data?.['reservationId']);
  switch (item.refType) {
    case 'reservation':
      return { path: item.refId ? `/panel/reservations/${item.refId}` : '/panel/reservations' };
    case 'appointment':
      if (item.type === 'appointment.cancelled' && reservationId) {
        return { path: `/panel/reservations/${reservationId}` };
      }
      return { path: reservationId ? `/panel/reservations/${reservationId}` : '/panel/agenda' };
    case 'lead':
      return { path: '/panel/leads' };
    case 'product':
      return { path: item.refId ? `/panel/inventory/${item.refId}` : '/panel/inventory' };
    case 'lab_order':
      return { path: item.refId ? `/panel/lab/${item.refId}` : '/panel/lab' };
    case 'sale':
      return { path: item.refId ? `/panel/sales/${item.refId}` : '/panel/sales' };
    case 'staff':
      return { path: '/panel/settings/staff' };
    default:
      return { path: '/panel' };
  }
}

function portalTarget(item: UserNotification): NotificationTarget {
  const code = text(item.data?.['code']);
  if (code && item.type === 'reservation.message') {
    return { path: '/mis-apartados', query: { chat: code } };
  }
  if (code && item.type === 'reservation.expiring') {
    return { path: '/mis-apartados', query: { agendar: code } };
  }
  return { path: '/mis-apartados' };
}

function adminTarget(item: UserNotification): NotificationTarget {
  return item.refType === 'optica' && item.refId
    ? { path: `/admin/opticas/${item.refId}` }
    : { path: '/admin' };
}

/** A dónde lleva una notificación según quién la recibe. */
export function notificationTarget(item: UserNotification, kind: Kind): NotificationTarget {
  if (kind === 'portal') return portalTarget(item);
  if (kind === 'admin') return adminTarget(item);
  return panelTarget(item);
}

/** Ícono de `shared/components/icon/icons.data.ts` según el tipo de notificación. */
export function notificationIcon(item: UserNotification): string {
  const [area] = item.type.split('.');
  switch (area) {
    case 'reservation':
      return item.type === 'reservation.message' ? 'chat-bubble-left-right' : 'bookmark';
    case 'appointment':
      return 'calendar-days';
    case 'lead':
      return 'user-plus';
    case 'stock':
      return 'archive-box';
    case 'lab':
      return 'eye';
    case 'staff':
      return 'user-group';
    case 'optica':
      return 'building-storefront';
    case 'sale':
      return 'receipt-percent';
    default:
      return 'bell';
  }
}

export interface Elapsed {
  unit: 'now' | 'minutes' | 'hours' | 'days' | 'date';
  value: number;
}

/** Hace cuánto ocurrió algo; pasada una semana conviene mostrar la fecha. */
export function elapsed(iso: string, now: number): Elapsed {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return { unit: 'now', value: 0 };
  if (minutes < 60) return { unit: 'minutes', value: minutes };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { unit: 'hours', value: hours };
  const days = Math.floor(hours / 24);
  return days < 7 ? { unit: 'days', value: days } : { unit: 'date', value: 0 };
}

export const BADGE_MAX = 99;

export function badgeLabel(unread: number): string {
  return unread > BADGE_MAX ? `${BADGE_MAX}+` : String(unread);
}

/** Título de la pestaña con el total sin leer por delante. */
export function titleWithUnread(title: string, unread: number): string {
  return unread > 0 ? `(${badgeLabel(unread)}) ${title}` : title;
}
