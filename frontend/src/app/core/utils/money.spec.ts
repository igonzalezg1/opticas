import { describe, expect, it } from 'vitest';
import {
  addDays,
  can,
  cashDifference,
  isValidRange,
  nextLabStatus,
  rangeFor,
  saleActions,
} from './money';

describe('money', () => {
  it('suma días sin salirse del calendario', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('rangos de reportes', () => {
    expect(rangeFor('today', '2026-12-01')).toEqual({ from: '2026-12-01', to: '2026-12-01' });
    expect(rangeFor('week', '2026-12-01')).toEqual({ from: '2026-11-25', to: '2026-12-01' });
    expect(rangeFor('month', '2026-12-10')).toEqual({ from: '2026-12-01', to: '2026-12-10' });
    expect(rangeFor('lastMonth', '2026-03-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(rangeFor('lastMonth', '2026-01-05')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });

  it('valida el rango', () => {
    expect(isValidRange({ from: '2026-01-01', to: '2026-01-31' })).toBe(true);
    expect(isValidRange({ from: '2026-02-01', to: '2026-01-31' })).toBe(false);
    expect(isValidRange({ from: '2024-01-01', to: '2026-01-31' })).toBe(false);
  });

  it('diferencia del corte', () => {
    expect(cashDifference(950, 1000)).toBe(-50);
    expect(cashDifference(null, 1000)).toBeNull();
  });

  it('permisos', () => {
    expect(can('seller', 'cancelSale')).toBe(false);
    expect(can('owner', 'cancelSale')).toBe(true);
    expect(can('cashier', 'voidPayment')).toBe(true);
    expect(can(undefined, 'sell')).toBe(false);
  });

  it('avance del laboratorio', () => {
    expect(nextLabStatus('ordered')).toBe('in_lab');
    expect(nextLabStatus('delivered')).toBeNull();
  });

  it('acciones de una venta', () => {
    const base = { balance: 0, deliveredAt: null, hasInvoice: false };
    expect(saleActions({ ...base, status: 'quote' }).canConvert).toBe(true);
    expect(saleActions({ ...base, status: 'paid' }).canPay).toBe(false);
    expect(saleActions({ ...base, status: 'open', balance: 10 }).canPay).toBe(true);
    expect(saleActions({ ...base, status: 'cancelled' }).canInvoice).toBe(false);
  });
});
