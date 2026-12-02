import type { UserRole } from '../users/user.entity';

export type Audience =
  | { kind: 'user'; userId: number }
  | {
      kind: 'optica';
      opticaId: number;
      /** El personal con sucursal fija solo recibe lo de su sucursal o lo que no trae sucursal. */
      branchId?: number | null;
      roles?: UserRole[];
    }
  | { kind: 'admin' };

export interface ChatMessageData {
  id: number;
  sender: 'customer' | 'optica';
  senderName: string;
  body: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface NotificationData {
  id: number;
  type: string;
  title: string;
  body: string;
  refType: string | null;
  refId: number | null;
  data: Record<string, unknown> | null;
  readAt: Date | null;
  createdAt: Date;
}

export interface RealtimeEventMap {
  'chat.message': {
    reservationId: number;
    code: string;
    message: ChatMessageData;
  };
  'chat.read': {
    reservationId: number;
    code: string;
    reader: 'customer' | 'optica';
    upToId: number;
  };
  'reservation.updated': {
    reservationId: number;
    code: string;
    status: string;
    branchId: number;
  };
  'appointment.updated': {
    appointmentId: number;
    branchId: number;
    startsAt: Date;
    status: string;
  };
  'lead.created': { leadId: number; branchId: number | null };
  'stock.updated': { productId: number; branchId: number; available: number };
  'sale.updated': {
    saleId: number;
    folio: string;
    branchId: number;
    status: string;
  };
  'lab.updated': {
    labOrderId: number;
    folio: string;
    saleId: number;
    branchId: number;
    status: string;
  };
  'notification.created': { notification: NotificationData };
  'notification.count': { unread: number };
  resync: Record<string, never>;
}

export type RealtimeType = keyof RealtimeEventMap;

export interface RealtimeEvent<T extends RealtimeType = RealtimeType> {
  type: T;
  data: RealtimeEventMap[T];
  audience: Audience | Audience[];
}

export interface BusMessage {
  type: RealtimeType;
  data: unknown;
  audience: Audience[];
}
