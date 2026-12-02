import { describe, expect, it } from 'vitest';
import { UserNotification } from '../models/inbox';
import {
  badgeLabel,
  elapsed,
  notificationIcon,
  notificationTarget,
  titleWithUnread,
} from './inbox';

const make = (overrides: Partial<UserNotification>): UserNotification => ({
  id: 1,
  type: 'reservation.new',
  title: 't',
  body: 'b',
  refType: null,
  refId: null,
  data: null,
  readAt: null,
  createdAt: '2026-12-02T10:00:00.000Z',
  ...overrides,
});

describe('notificationTarget', () => {
  it('lleva al personal a cada pantalla', () => {
    const go = (item: Partial<UserNotification>) => notificationTarget(make(item), 'panel').path;
    expect(go({ refType: 'reservation', refId: 7 })).toBe('/panel/reservations/7');
    expect(go({ refType: 'lead', refId: 3 })).toBe('/panel/leads');
    expect(go({ refType: 'product', refId: 9 })).toBe('/panel/inventory/9');
    expect(go({ refType: 'lab_order', refId: 4 })).toBe('/panel/lab/4');
    expect(go({ refType: 'staff', refId: 2 })).toBe('/panel/settings/staff');
    expect(go({ type: 'appointment.scheduled', refType: 'appointment', refId: 5 })).toBe(
      '/panel/agenda',
    );
    expect(
      go({
        type: 'appointment.cancelled',
        refType: 'appointment',
        refId: 5,
        data: { reservationId: 12 },
      }),
    ).toBe('/panel/reservations/12');
  });

  it('lleva al cliente a su apartado, al chat si es un mensaje', () => {
    const message = make({ type: 'reservation.message', data: { code: 'AP-ABC123' } });
    expect(notificationTarget(message, 'portal')).toEqual({
      path: '/mis-apartados',
      query: { chat: 'AP-ABC123' },
    });
    expect(notificationTarget(make({ type: 'reservation.confirmed' }), 'portal')).toEqual({
      path: '/mis-apartados',
    });
  });

  it('lleva al administrador a la óptica', () => {
    expect(
      notificationTarget(make({ type: 'optica.new', refType: 'optica', refId: 8 }), 'admin').path,
    ).toBe('/admin/opticas/8');
  });
});

describe('notificationIcon', () => {
  it('usa un ícono por tipo y la campana si no conoce el tipo', () => {
    expect(notificationIcon(make({ type: 'reservation.message' }))).toBe('chat-bubble-left-right');
    expect(notificationIcon(make({ type: 'algo.raro' }))).toBe('bell');
  });
});

describe('elapsed', () => {
  const now = new Date('2026-12-02T12:00:00.000Z').getTime();
  it('elige la unidad', () => {
    expect(elapsed('2026-12-02T11:59:50.000Z', now).unit).toBe('now');
    expect(elapsed('2026-12-02T11:45:00.000Z', now)).toEqual({ unit: 'minutes', value: 15 });
    expect(elapsed('2026-12-02T09:00:00.000Z', now)).toEqual({ unit: 'hours', value: 3 });
    expect(elapsed('2026-11-30T12:00:00.000Z', now)).toEqual({ unit: 'days', value: 2 });
    expect(elapsed('2026-11-01T12:00:00.000Z', now).unit).toBe('date');
  });
});

describe('contador', () => {
  it('muestra 99+ y antepone el total al título', () => {
    expect(badgeLabel(7)).toBe('7');
    expect(badgeLabel(100)).toBe('99+');
    expect(titleWithUnread('Inicio · Nítido', 3)).toBe('(3) Inicio · Nítido');
    expect(titleWithUnread('Inicio · Nítido', 0)).toBe('Inicio · Nítido');
  });
});
