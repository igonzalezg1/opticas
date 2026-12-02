import { describe, expect, it } from 'vitest';
import {
  CartLine,
  PaymentLine,
  cartLineToPayload,
  cartTotals,
  cashChange,
  formatDiopter,
  formatFileSize,
  needsPrescriptionFile,
  rxFileProblem,
  parseNumber,
  prescriptionHasData,
  prescriptionProblem,
  emptyPrescription,
  remainingBalance,
  stockShortfall,
  taxBreakdown,
} from './sales';

const line = (changes: Partial<CartLine> = {}): CartLine => ({
  key: 'a',
  productId: null,
  kind: 'lens',
  description: 'Mica',
  sku: null,
  quantity: 1,
  unitPrice: 100,
  discount: 0,
  lensDetail: {},
  available: null,
  ...changes,
});

const pay = (changes: Partial<PaymentLine>): PaymentLine => ({
  key: 'p',
  method: 'cash',
  amount: 0,
  reference: '',
  received: null,
  ...changes,
});

describe('sales', () => {
  it('totales con descuento por partida y general', () => {
    const totals = cartTotals([line({ quantity: 2, unitPrice: 500, discount: 100 }), line()], 50);
    expect(totals.subtotal).toBe(1000);
    expect(totals.discount).toBe(50);
    expect(totals.total).toBe(950);
  });

  it('el descuento general no pasa del subtotal', () => {
    expect(cartTotals([line()], 500).total).toBe(0);
  });

  it('desglosa el IVA incluido', () => {
    expect(taxBreakdown(116)).toEqual({ taxBase: 100, tax: 16 });
  });

  it('calcula cambio y saldo', () => {
    const lines = [pay({ amount: 300, received: 500 }), pay({ method: 'card', amount: 200 })];
    expect(cashChange(lines)).toBe(200);
    expect(remainingBalance(1000, lines)).toBe(500);
  });

  it('avisa cuando no alcanza la existencia', () => {
    const a = line({ key: 'a', productId: 1, quantity: 2, available: 3 });
    const b = line({ key: 'b', productId: 1, quantity: 2, available: 3 });
    expect(stockShortfall([a, b], a)).toBe(1);
    expect(stockShortfall([a], a)).toBe(0);
  });

  it('partida libre manda tipo, descripción y precio', () => {
    const payload = cartLineToPayload(line({ discount: 10 }));
    expect(payload).toMatchObject({
      kind: 'lens',
      description: 'Mica',
      unitPrice: 100,
      discount: 10,
    });
    expect(cartLineToPayload(line({ productId: 7 }))).toEqual({ quantity: 1, productId: 7 });
  });

  it('formatea dioptrías', () => {
    expect(formatDiopter(1.5)).toBe('+1.50');
    expect(formatDiopter(-2)).toBe('-2.00');
    expect(formatDiopter(null)).toBe('—');
  });

  it('lee números con coma', () => {
    expect(parseNumber('-1,25')).toBe(-1.25);
    expect(parseNumber('')).toBeNull();
  });

  it('revisa la graduación', () => {
    const rx = emptyPrescription();
    expect(prescriptionHasData(rx)).toBe(false);
    rx.od.cylinder = -1;
    expect(prescriptionProblem(rx)).toBe('axisRequired');
    rx.od.axis = 90;
    expect(prescriptionProblem(rx)).toBeNull();
    rx.od.sphere = 1.1;
    expect(prescriptionProblem(rx)).toBe('step');
  });
});

describe('archivo de la receta firmada', () => {
  const rx = {
    ...emptyPrescription(),
    od: { ...emptyPrescription().od, sphere: -1.5 },
  };

  it('valida tipo y tamaño', () => {
    expect(rxFileProblem({ type: 'application/pdf', size: 1000 })).toBeNull();
    expect(rxFileProblem({ type: 'image/webp', size: 10 * 1024 * 1024 })).toBeNull();
    expect(rxFileProblem({ type: 'image/gif', size: 1000 })).toBe('type');
    expect(rxFileProblem({ type: 'image/png', size: 10 * 1024 * 1024 + 1 })).toBe('size');
    expect(rxFileProblem({ type: 'image/png', size: 0 })).toBe('empty');
  });

  it('exige archivo solo con receta a mano', () => {
    expect(needsPrescriptionFile({ prescription: rx, examId: null, fileId: null })).toBe(true);
    expect(needsPrescriptionFile({ prescription: rx, examId: 4, fileId: null })).toBe(false);
    expect(needsPrescriptionFile({ prescription: rx, examId: null, fileId: 'abc' })).toBe(false);
    expect(
      needsPrescriptionFile({ prescription: emptyPrescription(), examId: null, fileId: null }),
    ).toBe(false);
    expect(needsPrescriptionFile({ prescription: null, examId: null, fileId: null })).toBe(false);
  });

  it('da formato legible al tamaño', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2 KB');
    expect(formatFileSize(3.5 * 1024 * 1024)).toBe('3.5 MB');
  });
});
