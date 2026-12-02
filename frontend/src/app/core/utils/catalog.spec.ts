import { describe, expect, it } from 'vitest';
import { moveItem, parseAmount, stockLevel, validateProductForm } from './catalog';

describe('catalog', () => {
  it('lee montos escritos a mano', () => {
    expect(parseAmount('$1,250.5')).toBe(1250.5);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('-4')).toBeNull();
  });

  it('nivel de existencia', () => {
    const stock = (available: number, minQuantity: number) => ({
      tracksStock: true,
      stock: { branchId: 1, quantity: available, reserved: 0, available, minQuantity },
    });
    expect(stockLevel(stock(0, 2))).toBe('out');
    expect(stockLevel(stock(2, 2))).toBe('low');
    expect(stockLevel(stock(5, 2))).toBe('ok');
    expect(stockLevel(stock(5, 0))).toBe('ok');
    expect(stockLevel({ ...stock(0, 0), tracksStock: false })).toBe('ok');
  });

  it('valida el alta', () => {
    const values = {
      kind: 'frame' as const,
      name: 'A',
      price: '',
      cost: 'x',
      tracksStock: true,
      initialQuantity: '2.5',
      initialMinimum: '',
    };
    expect(validateProductForm(values, true)).toEqual(['name', 'price', 'cost', 'initialQuantity']);
    expect(validateProductForm(values, false)).not.toContain('cost');
  });

  it('reordena fotos', () => {
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
});
