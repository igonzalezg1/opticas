import { describe, expect, it } from 'vitest';
import { PublicProduct } from '../models/portal';
import {
  emptyFilters,
  filtersFromParams,
  filtersToParams,
  mapsLink,
  newPhoneSession,
  parsePhoneSession,
  productAvailability,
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

  it('guarda el token de teléfono solo mientras vale', () => {
    const now = 1_000_000;
    const raw = JSON.stringify(newPhoneSession('3312345678', 'token', now));
    expect(parsePhoneSession(raw, now + 60_000)?.token).toBe('token');
    expect(parsePhoneSession(raw, now + 30 * 60_000)).toBeNull();
    expect(parsePhoneSession('basura', now)).toBeNull();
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
