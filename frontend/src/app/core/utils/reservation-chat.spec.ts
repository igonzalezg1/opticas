import { describe, expect, it } from 'vitest';
import { ChatMessage } from '../models/portal';
import {
  ChatEntry,
  groupByDay,
  isChatClosed,
  isSendable,
  lastServerId,
  localDay,
  mergeMessages,
  previewMessage,
  sortByAttention,
} from './reservation-chat';

const message = (id: number, createdAt = '2026-12-03T18:00:00Z'): ChatMessage => ({
  id,
  sender: 'customer',
  senderName: 'Ana',
  body: `m${id}`,
  readAt: null,
  createdAt,
});

describe('reservation-chat', () => {
  it('valida el cuerpo del mensaje', () => {
    expect(isSendable('   ')).toBe(false);
    expect(isSendable(' hola ')).toBe(true);
    expect(isSendable('a'.repeat(1001))).toBe(false);
  });

  it('une sin repetir, ordena y deja los envíos pendientes al final', () => {
    const pending: ChatEntry = { ...message(-1), delivery: 'sending' };
    const current = mergeMessages([pending], [message(2), message(1)]);
    expect(current.map((entry) => entry.id)).toEqual([1, 2, -1]);
    const next = mergeMessages(current, [message(2), message(3)]);
    expect(next.map((entry) => entry.id)).toEqual([1, 2, 3, -1]);
    expect(lastServerId(next)).toBe(3);
  });

  it('refresca la lectura de un mensaje ya recibido', () => {
    const first = mergeMessages([], [message(1)]);
    const read = mergeMessages(first, [{ ...message(1), readAt: '2026-12-03T19:00:00Z' }]);
    expect(read[0].readAt).not.toBeNull();
  });

  it('agrupa por día en la zona de la sucursal', () => {
    const entries = mergeMessages(
      [],
      [message(1, '2026-12-04T05:30:00Z'), message(2, '2026-12-04T20:00:00Z')],
    );
    expect(localDay('2026-12-04T05:30:00Z', 'America/Mexico_City')).toBe('2026-12-03');
    expect(groupByDay(entries, 'America/Mexico_City').map((day) => day.entries.length)).toEqual([
      1, 1,
    ]);
  });

  it('recorta la vista previa', () => {
    expect(previewMessage('hola\n\n  mundo')).toBe('hola mundo');
    expect(previewMessage('x'.repeat(100), 10)).toHaveLength(10);
  });

  it('cierra el chat 7 días después de resolverse', () => {
    const now = new Date('2026-12-20T12:00:00Z').getTime();
    const base = { expiresAt: '2026-12-10T00:00:00Z' };
    expect(isChatClosed({ ...base, status: 'confirmed', resolvedAt: null }, now)).toBe(true);
    expect(
      isChatClosed({ ...base, status: 'rejected', resolvedAt: '2026-12-18T00:00:00Z' }, now),
    ).toBe(false);
    expect(
      isChatClosed({ expiresAt: '2026-12-25T00:00:00Z', status: 'pending', resolvedAt: null }, now),
    ).toBe(false);
  });

  it('sube los apartados con atención pendiente', () => {
    const items = [
      { id: 1, status: 'confirmed' as const, unreadMessages: 0 },
      { id: 2, status: 'confirmed' as const, unreadMessages: 3 },
      { id: 3, status: 'pending' as const, unreadMessages: 0 },
    ];
    expect(sortByAttention(items).map((item) => item.id)).toEqual([2, 3, 1]);
  });
});
