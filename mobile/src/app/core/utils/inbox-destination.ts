import { UserNotification } from '../models/inbox';
import { notificationTarget } from './inbox';

export type NotificationDestination =
  | {
      name: 'Reservation' | 'ReservationChat' | 'Product' | 'LabOrder' | 'Sale';
      params: { id: number };
    }
  | {
      name: 'Leads' | 'Agenda' | 'Staff' | 'Inventory' | 'Lab' | 'Today' | 'Reservations' | 'Sales';
      params?: undefined;
    };

/** Pantalla de la app a la que lleva una notificación; traduce el destino web de `notificationTarget`. */
export function notificationDestination(item: UserNotification): NotificationDestination {
  const { path } = notificationTarget(item, 'panel');
  const [, , area, id] = path.split('/');
  const numericId = Number(id);
  const hasId = Number.isFinite(numericId) && id !== undefined;
  switch (area) {
    case 'reservations':
      if (!hasId) return { name: 'Reservations' };
      return item.type === 'reservation.message'
        ? { name: 'ReservationChat', params: { id: numericId } }
        : { name: 'Reservation', params: { id: numericId } };
    case 'leads':
      return { name: 'Leads' };
    case 'agenda':
      return { name: 'Agenda' };
    case 'inventory':
      return hasId ? { name: 'Product', params: { id: numericId } } : { name: 'Inventory' };
    case 'lab':
      return hasId ? { name: 'LabOrder', params: { id: numericId } } : { name: 'Lab' };
    case 'sales':
      return hasId ? { name: 'Sale', params: { id: numericId } } : { name: 'Sales' };
    case 'settings':
      return { name: 'Staff' };
    default:
      return { name: 'Today' };
  }
}
