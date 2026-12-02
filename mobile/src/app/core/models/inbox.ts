export type NotificationRefType =
  'reservation' | 'appointment' | 'lead' | 'sale' | 'lab_order' | 'product' | 'optica' | 'staff';

export interface UserNotification {
  id: number;
  type: string;
  title: string;
  body: string;
  refType: NotificationRefType | null;
  refId: number | null;
  data: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPage {
  items: UserNotification[];
  total: number;
  page: number;
  limit: number;
}

export interface UnreadCount {
  unread: number;
}

export interface NotificationReadResult {
  id: number;
  readAt: string;
  unread: number;
}

export interface NotificationTarget {
  path: string;
  query?: Record<string, string>;
}
