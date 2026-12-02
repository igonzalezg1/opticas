import { describe, expect, it } from 'vitest';
import { UserNotification } from '../models/inbox';
import {
  appendPage,
  applyAllRead,
  applyCreated,
  applyRead,
  nextAttemptAfterClose,
  parseRealtimeMessage,
  reconnectDelay,
  socketUrl,
} from './realtime';

describe('reconnectDelay', () => {
  it('duplica la espera hasta 30 s', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 10].map((attempt) => reconnectDelay(attempt, 0.5))).toEqual([
      1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000,
    ]);
  });

  it('varía un 20 % hacia cada lado', () => {
    expect(reconnectDelay(2, 0)).toBe(3200);
    expect(reconnectDelay(2, 1)).toBe(4800);
  });
});

describe('socketUrl', () => {
  it('deriva el origen de una ruta relativa', () => {
    expect(socketUrl('/api', 'abc', 'https://nitido.zelunko.com')).toBe(
      'wss://nitido.zelunko.com/api/realtime?ticket=abc',
    );
    expect(socketUrl('/api', 'abc', 'http://localhost:4200')).toBe(
      'ws://localhost:4200/api/realtime?ticket=abc',
    );
  });

  it('respeta una dirección absoluta y escapa el boleto', () => {
    expect(socketUrl('https://api.zelunko.com/api/', 'a b', 'http://localhost:4200')).toBe(
      'wss://api.zelunko.com/api/realtime?ticket=a%20b',
    );
  });
});

describe('parseRealtimeMessage', () => {
  it('lee mensajes válidos y descarta el resto', () => {
    expect(parseRealtimeMessage('{"type":"ready","data":{}}')).toEqual({ type: 'ready', data: {} });
    expect(parseRealtimeMessage('no es json')).toBeNull();
    expect(parseRealtimeMessage('{"data":{}}')).toBeNull();
    expect(parseRealtimeMessage('[]')).toBeNull();
    expect(parseRealtimeMessage(new ArrayBuffer(1))).toBeNull();
  });
});

describe('nextAttemptAfterClose', () => {
  it('no reintenta con 4401', () => {
    expect(nextAttemptAfterClose(4401, 2).retry).toBe(false);
  });

  it('espera más con 4409', () => {
    expect(nextAttemptAfterClose(4409, 0)).toEqual({ retry: true, attempt: 5 });
    expect(nextAttemptAfterClose(4409, 8)).toEqual({ retry: true, attempt: 8 });
  });

  it('reintenta en cualquier otro cierre', () => {
    expect(nextAttemptAfterClose(1006, 3)).toEqual({ retry: true, attempt: 3 });
  });
});

const notification = (id: number, readAt: string | null = null): UserNotification => ({
  id,
  type: 'reservation.message',
  title: `n${id}`,
  body: '',
  refType: null,
  refId: null,
  data: null,
  readAt,
  createdAt: '2026-12-02T10:00:00.000Z',
});

describe('lista de notificaciones', () => {
  it('pone la nueva al principio', () => {
    const list = applyCreated([notification(1)], notification(2));
    expect(list.map((item) => item.id)).toEqual([2, 1]);
  });

  it('reemplaza una existente y la sube', () => {
    const updated = { ...notification(1), title: 'otra' };
    const list = applyCreated([notification(3), notification(2), notification(1)], updated);
    expect(list.map((item) => item.id)).toEqual([1, 3, 2]);
    expect(list[0].title).toBe('otra');
  });

  it('marca una o todas como leídas sin tocar las ya leídas', () => {
    const at = '2026-12-02T11:00:00.000Z';
    const first = '2026-12-01T00:00:00.000Z';
    const list = [notification(1), notification(2, first)];
    expect(applyRead(list, 1, at).map((item) => item.readAt)).toEqual([at, first]);
    expect(applyAllRead(list, at).map((item) => item.readAt)).toEqual([at, first]);
  });

  it('agrega una página sin repetir', () => {
    const list = appendPage([notification(2), notification(1)], [notification(1), notification(0)]);
    expect(list.map((item) => item.id)).toEqual([2, 1, 0]);
  });
});
