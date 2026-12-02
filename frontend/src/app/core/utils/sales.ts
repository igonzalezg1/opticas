import { ProductView } from '../models/catalog';
import {
  EyeRx,
  LensDetail,
  PaymentMethod,
  PaymentPayload,
  Prescription,
  ProductKind,
  SaleItemPayload,
} from '../models/money';

export const IVA_RATE = 0.16;

export const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export interface CartLine {
  key: string;
  productId: number | null;
  kind: ProductKind;
  description: string;
  sku: string | null;
  quantity: number;
  unitPrice: number;
  discount: number;
  lensDetail: LensDetail;
  /** `null`: el producto no controla existencias o es una partida libre. */
  available: number | null;
}

export interface PaymentLine {
  key: string;
  method: PaymentMethod;
  amount: number;
  reference: string;
  /** Efectivo entregado por el cliente; solo se usa con `method: 'cash'`. */
  received: number | null;
}

export function lineGross(line: Pick<CartLine, 'quantity' | 'unitPrice'>): number {
  return round2(line.quantity * line.unitPrice);
}

export function lineTotal(line: Pick<CartLine, 'quantity' | 'unitPrice' | 'discount'>): number {
  return Math.max(0, round2(lineGross(line) - (line.discount || 0)));
}

export interface CartTotals {
  subtotal: number;
  discount: number;
  total: number;
  taxBase: number;
  tax: number;
}

export function taxBreakdown(total: number): { taxBase: number; tax: number } {
  const taxBase = round2(total / (1 + IVA_RATE));
  return { taxBase, tax: round2(total - taxBase) };
}

export function cartTotals(lines: CartLine[], generalDiscount: number): CartTotals {
  const subtotal = round2(lines.reduce((sum, line) => sum + lineTotal(line), 0));
  const discount = Math.min(Math.max(0, generalDiscount || 0), subtotal);
  const total = round2(subtotal - discount);
  return { subtotal, discount, total, ...taxBreakdown(total) };
}

export function paymentsTotal(lines: PaymentLine[]): number {
  return round2(lines.reduce((sum, line) => sum + (line.amount || 0), 0));
}

/** Cambio a devolver: lo recibido en efectivo que pasa de lo que se aplica a la venta. */
export function cashChange(lines: PaymentLine[]): number {
  return round2(
    lines.reduce(
      (sum, line) =>
        line.method === 'cash' && line.received !== null
          ? sum + Math.max(0, line.received - line.amount)
          : sum,
      0,
    ),
  );
}

export function remainingBalance(total: number, lines: PaymentLine[]): number {
  return Math.max(0, round2(total - paymentsTotal(lines)));
}

export function paymentLinesToPayload(lines: PaymentLine[]): PaymentPayload[] {
  return lines
    .filter((line) => line.amount > 0)
    .map((line) => ({
      method: line.method,
      amount: round2(line.amount),
      ...(line.reference.trim() ? { reference: line.reference.trim() } : {}),
    }));
}

export function hasCashPayment(lines: PaymentLine[]): boolean {
  return lines.some((line) => line.method === 'cash' && line.amount > 0);
}

export function lensDetailIsEmpty(detail: LensDetail | null | undefined): boolean {
  return (
    !detail ||
    (!detail.design?.trim() &&
      !detail.material?.trim() &&
      !detail.tint?.trim() &&
      !detail.notes?.trim() &&
      !(detail.treatments ?? []).length)
  );
}

export function cleanLensDetail(detail: LensDetail | null | undefined): LensDetail | undefined {
  if (lensDetailIsEmpty(detail)) return undefined;
  const result: LensDetail = {};
  if (detail?.design?.trim()) result.design = detail.design.trim();
  if (detail?.material?.trim()) result.material = detail.material.trim();
  if (detail?.treatments?.length) result.treatments = detail.treatments;
  if (detail?.tint?.trim()) result.tint = detail.tint.trim();
  if (detail?.notes?.trim()) result.notes = detail.notes.trim();
  return result;
}

export function cartLineToPayload(line: CartLine): SaleItemPayload {
  const item: SaleItemPayload = { quantity: line.quantity };
  if (line.productId) item.productId = line.productId;
  else {
    item.kind = line.kind;
    item.description = line.description.trim();
    item.unitPrice = round2(line.unitPrice);
  }
  if (line.discount > 0) item.discount = round2(line.discount);
  const lensDetail = cleanLensDetail(line.lensDetail);
  if (lensDetail) item.lensDetail = lensDetail;
  return item;
}

export function cartLineFromProduct(product: ProductView, key: string): CartLine {
  return {
    key,
    productId: product.id,
    kind: product.kind,
    description: [product.name, product.color].filter(Boolean).join(' · '),
    sku: product.sku ?? product.barcode,
    quantity: 1,
    unitPrice: product.price,
    discount: 0,
    lensDetail: {},
    available: product.tracksStock ? product.stock.available : null,
  };
}

/** Piezas que faltan para cubrir lo pedido; 0 si alcanza o no hay control de existencias. */
export function stockShortfall(lines: CartLine[], line: CartLine): number {
  if (line.available === null || line.productId === null) return 0;
  const requested = lines
    .filter((other) => other.productId === line.productId)
    .reduce((sum, other) => sum + other.quantity, 0);
  return Math.max(0, requested - line.available);
}

export function isFree(line: CartLine): boolean {
  return line.productId === null;
}

export function emptyEye(): EyeRx {
  return {
    sphere: null,
    cylinder: null,
    axis: null,
    add: null,
    prism: null,
    prismBase: null,
    acuity: null,
  };
}

export function emptyPrescription(): Prescription {
  return {
    od: emptyEye(),
    os: emptyEye(),
    pdFar: null,
    pdNear: null,
    pdRight: null,
    pdLeft: null,
    fittingHeight: null,
  };
}

const EYE_KEYS: (keyof EyeRx)[] = ['sphere', 'cylinder', 'axis', 'add', 'prism'];

export function eyeHasData(eye: EyeRx | null | undefined): boolean {
  return !!eye && EYE_KEYS.some((key) => eye[key] !== null && eye[key] !== undefined);
}

export function prescriptionHasData(rx: Prescription | null | undefined): boolean {
  return !!rx && (eyeHasData(rx.od) || eyeHasData(rx.os));
}

/** `1.5` → `+1.50`; `-2` → `-2.00`; vacío → `—`. */
export function formatDiopter(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const text = Math.abs(value).toFixed(2);
  return value > 0 ? `+${text}` : value < 0 ? `-${text}` : text;
}

export function formatAxis(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${value}°`;
}

export function formatMillimeters(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${value} mm`;
}

/** Número de un campo de texto (acepta coma decimal); `null` si está vacío o no es número. */
export function parseNumber(text: string | number | null | undefined): number | null {
  if (text === null || text === undefined) return null;
  if (typeof text === 'number') return Number.isFinite(text) ? text : null;
  const clean = text.trim().replace(',', '.');
  if (!clean) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? value : null;
}

export type RxProblem = 'step' | 'axisRequired' | 'axisRange';

/** Primer problema de una graduación según las reglas del API; `null` si está bien. */
export function prescriptionProblem(rx: Prescription): RxProblem | null {
  for (const eye of [rx.od, rx.os]) {
    for (const key of ['sphere', 'cylinder', 'add'] as const) {
      const value = eye[key];
      if (
        value !== null &&
        value !== undefined &&
        Math.abs(value * 4 - Math.round(value * 4)) > 1e-9
      )
        return 'step';
    }
    if (eye.cylinder && (eye.axis === null || eye.axis === undefined)) return 'axisRequired';
    if (eye.axis !== null && eye.axis !== undefined && (eye.axis < 0 || eye.axis > 180))
      return 'axisRange';
  }
  return null;
}

/** Quita lo vacío para mandar al API; `undefined` si no hay graduación. */
export function cleanPrescription(rx: Prescription): Prescription | undefined {
  if (!prescriptionHasData(rx)) return undefined;
  return rx;
}

export function copyPrescription(rx: Prescription): Prescription {
  return {
    ...emptyPrescription(),
    ...rx,
    od: { ...emptyEye(), ...rx.od },
    os: { ...emptyEye(), ...rx.os },
  };
}

export const LENS_DESIGNS = ['monofocal', 'bifocal', 'progressive', 'occupational'] as const;
export const LENS_MATERIALS = ['cr39', 'polycarbonate', 'highIndex', 'trivex', 'glass'] as const;
export const LENS_TREATMENTS = [
  'antiReflective',
  'photochromic',
  'blueLight',
  'hardCoat',
  'polarized',
] as const;

export const RX_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const RX_FILE_MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export const RX_FILE_ACCEPT = RX_FILE_MIMES.join(',');

export type RxFileProblem = 'type' | 'size' | 'empty';

export function rxFileProblem(file: { type: string; size: number }): RxFileProblem | null {
  if (!(RX_FILE_MIMES as readonly string[]).includes(file.type)) return 'type';
  if (file.size <= 0) return 'empty';
  if (file.size > RX_FILE_MAX_BYTES) return 'size';
  return null;
}

/** `true` cuando la receta es de otra parte (sin examen) y todavía no tiene el archivo firmado. */
export function needsPrescriptionFile(input: {
  prescription: Prescription | null | undefined;
  examId: number | null | undefined;
  fileId: string | null | undefined;
}): boolean {
  return prescriptionHasData(input.prescription) && !input.examId && !input.fileId;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
