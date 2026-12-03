import { describe, expect, it } from 'vitest';
import { ChatMessage, PublicProduct } from '../models/portal';
import { unsealUrl } from './url-seal';
import {
  emptyFilters,
  filtersFromParams,
  filtersToParams,
  mapsLink,
  addDays,
  lastMessageId,
  mergeMessages,
  pickupDays,
  productAvailability,
  productStockLabel,
  reserveReturnUrl,
  safeCustomerReturnUrl,
  stockLabel,
  stateTimezone,
  timeLeft,
} from './portal';

const product = (statuses: ('available' | 'low' | 'out')[]) =>
  ({
    availability: statuses.map((status, index) => ({
      branchId: index,
      branchName: `S${index}`,
      status,
    })),
  }) as unknown as PublicProduct;

describe('portal', () => {
  it('toma la mejor disponibilidad', () => {
    expect(productAvailability(product(['out', 'low']))).toBe('low');
    expect(productAvailability(product(['out', 'available']))).toBe('available');
    expect(productAvailability(product([]))).toBe('out');
  });

  it('ida y vuelta de filtros por URL e ignora valores inválidos', () => {
    const filters = {
      ...emptyFilters(),
      q: 'ray',
      kind: 'sunglasses' as const,
      state: 'JAL',
      city: 'Zapopan',
      minPrice: 500,
      sort: 'price_asc' as const,
    };
    const params = filtersToParams(filters);
    const back = filtersFromParams((key) => params[key] ?? null);
    expect(back).toEqual(filters);
    const bad = filtersFromParams(
      (key) => ({ kind: 'robot', minPrice: '-3', sort: 'x', branchId: 'a' })[key as 'kind'] ?? null,
    );
    expect(bad.kind).toBe('');
    expect(bad.minPrice).toBeNull();
    expect(bad.sort).toBe('recent');
    expect(bad.branchId).toBeNull();
  });

  it('la ciudad no viaja sin estado', () => {
    expect(filtersToParams({ ...emptyFilters(), city: 'Zapopan' })['city']).toBeNull();
  });

  it('calcula cuánto falta', () => {
    const now = Date.parse('2026-12-01T10:00:00Z');
    expect(timeLeft('2026-12-01T09:00:00Z', now).expired).toBe(true);
    const left = timeLeft('2026-12-03T12:30:00Z', now);
    expect(left).toMatchObject({ expired: false, days: 2, hours: 2, minutes: 30 });
  });

  it('dice cuántas piezas quedan', () => {
    expect(stockLabel('available', 5)).toEqual({ key: 'count', count: 5 });
    expect(stockLabel('low', 2)).toEqual({ key: 'left', count: 2 });
    expect(stockLabel('low', 1)).toEqual({ key: 'last', count: 1 });
    expect(stockLabel('out', 0)).toEqual({ key: 'out', count: null });
    expect(stockLabel('available', null)).toEqual({ key: 'plain', count: null });
    expect(stockLabel('available', 0).key).toBe('out');
  });

  it('el total del producto usa la mejor sucursal para el estado', () => {
    const item = {
      availability: [
        { branchId: 1, branchName: 'A', status: 'out', available: 0 },
        { branchId: 2, branchName: 'B', status: 'low', available: 2 },
      ],
      totalAvailable: 2,
    } as unknown as PublicProduct;
    expect(productStockLabel(item)).toEqual({ key: 'left', count: 2 });
  });

  it('solo acepta rutas internas del portal como destino', () => {
    expect(safeCustomerReturnUrl('/lentes/4?apartar=1')).toBe('/lentes/4?apartar=1');
    expect(safeCustomerReturnUrl('//malo.com')).toBe('/mis-apartados');
    expect(safeCustomerReturnUrl('https://malo.com')).toBe('/mis-apartados');
    expect(safeCustomerReturnUrl('/panel/ventas')).toBe('/mis-apartados');
    expect(safeCustomerReturnUrl('/cuenta/entrar?x=1')).toBe('/mis-apartados');
    expect(safeCustomerReturnUrl(null)).toBe('/mis-apartados');
    expect(unsealUrl(reserveReturnUrl(9))).toBe('/lentes/9?apartar=1');
    expect(reserveReturnUrl(9)).not.toContain('/9');
  });

  it('los días para pasar van de hoy al vencimiento en la zona de la sucursal', () => {
    const now = Date.parse('2026-12-03T05:30:00Z');
    expect(pickupDays(now, '2026-12-05T20:00:00Z', 'America/Mexico_City')).toEqual([
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ]);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('junta mensajes sin repetir y en orden', () => {
    const message = (id: number) => ({ id, body: String(id) }) as unknown as ChatMessage;
    const merged = mergeMessages([message(2), message(1)], [message(2), message(3)]);
    expect(merged.map((item) => item.id)).toEqual([1, 2, 3]);
    expect(lastMessageId(merged)).toBe(3);
    expect(lastMessageId([])).toBe(0);
  });

  it('zona horaria por estado', () => {
    expect(stateTimezone('SON')).toBe('America/Hermosillo');
    expect(stateTimezone('JAL')).toBe('America/Mexico_City');
    expect(stateTimezone(null)).toBe('America/Mexico_City');
  });

  it('enlace de mapa con coordenadas o domicilio', () => {
    const base = {
      street: 'Av. Vallarta 100',
      neighborhood: null,
      city: 'Guadalajara',
      postalCode: null,
      name: 'x',
    };
    expect(mapsLink({ ...base, latitude: 20.6, longitude: -103.3 })).toContain('20.6,-103.3');
    expect(mapsLink({ ...base, latitude: null, longitude: null })).toContain('Vallarta');
    expect(
      mapsLink({
        street: null,
        neighborhood: null,
        city: null,
        postalCode: null,
        name: 'x',
        latitude: null,
        longitude: null,
      }),
    ).toBeNull();
  });
});
