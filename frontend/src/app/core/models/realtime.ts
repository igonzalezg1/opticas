import { ChatMessage } from './portal';
import { UserNotification } from './inbox';

export type RealtimeStatus = 'offline' | 'connecting' | 'online';

export interface RealtimeMessage {
  type: string;
  data: unknown;
}

export interface RealtimeTicket {
  ticket: string;
  expiresIn: number;
}

export interface ChatMessageEvent {
  reservationId: number;
  code: string;
  message: ChatMessage;
}

export interface ChatReadEvent {
  reservationId: number;
  code: string;
  reader: 'customer' | 'optica';
  upToId: number;
}

export interface ReservationUpdatedEvent {
  reservationId: number;
  code: string;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'expired' | 'fulfilled';
  branchId: number;
}

export interface AppointmentUpdatedEvent {
  appointmentId: number;
  branchId: number;
  startsAt: string;
  status: 'scheduled' | 'confirmed' | 'arrived' | 'done' | 'cancelled' | 'no_show';
}

export interface LeadCreatedEvent {
  leadId: number;
  branchId: number | null;
}

export interface StockUpdatedEvent {
  productId: number;
  branchId: number;
  available: number;
}

export interface SaleUpdatedEvent {
  saleId: number;
  folio: string;
  branchId: number;
  status: 'quote' | 'open' | 'paid' | 'cancelled';
}

export interface LabUpdatedEvent {
  labOrderId: number;
  folio: string;
  saleId: number;
  branchId: number;
  status: 'ordered' | 'in_lab' | 'beveling' | 'ready' | 'delivered' | 'cancelled';
}

export interface NotificationCreatedEvent {
  notification: UserNotification;
}

export interface NotificationCountEvent {
  unread: number;
}

export interface RealtimeEvents {
  'chat.message': ChatMessageEvent;
  'chat.read': ChatReadEvent;
  'reservation.updated': ReservationUpdatedEvent;
  'appointment.updated': AppointmentUpdatedEvent;
  'lead.created': LeadCreatedEvent;
  'stock.updated': StockUpdatedEvent;
  'sale.updated': SaleUpdatedEvent;
  'lab.updated': LabUpdatedEvent;
  'notification.created': NotificationCreatedEvent;
  'notification.count': NotificationCountEvent;
}

export type RealtimeEventType = keyof RealtimeEvents;
