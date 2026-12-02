import { ProductKind, ProductView, StockView } from '../models/catalog';

export type StockLevel = 'out' | 'low' | 'ok';

export function stockLevel(product: Pick<ProductView, 'tracksStock' | 'stock'>): StockLevel {
  if (!product.tracksStock) return 'ok';
  if (product.stock.available <= 0) return 'out';
  return needsRestock(product.stock) ? 'low' : 'ok';
}

export function needsRestock(stock: Pick<StockView, 'minQuantity' | 'available'>): boolean {
  return stock.minQuantity > 0 && stock.available <= stock.minQuantity;
}

/** Texto de un monto escrito por la persona ("1,250.50", "$900") a número; `null` si no sirve. */
export function parseAmount(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? raw : null;
  const cleaned = raw.replace(/[\s$,]/g, '');
  if (cleaned === '') return null;
  const value = Number(cleaned);
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
}

export interface ProductFormValues {
  kind: ProductKind;
  name: string;
  price: string;
  cost: string;
  tracksStock: boolean;
  initialQuantity: string;
  initialMinimum: string;
}

export type ProductFormError = 'name' | 'price' | 'cost' | 'initialQuantity' | 'initialMinimum';

export function validateProductForm(values: ProductFormValues, canEditCost: boolean) {
  const errors: ProductFormError[] = [];
  const name = values.name.trim();
  if (name.length < 2 || name.length > 160) errors.push('name');
  if (parseAmount(values.price) === null) errors.push('price');
  if (canEditCost && values.cost.trim() !== '' && parseAmount(values.cost) === null) {
    errors.push('cost');
  }
  if (values.tracksStock) {
    if (values.initialQuantity.trim() !== '' && !isWholeNumber(values.initialQuantity)) {
      errors.push('initialQuantity');
    }
    if (values.initialMinimum.trim() !== '' && !isWholeNumber(values.initialMinimum)) {
      errors.push('initialMinimum');
    }
  }
  return errors;
}

export function isWholeNumber(raw: string): boolean {
  return /^\d{1,6}$/.test(raw.trim());
}

/** Sube o baja una posición; devuelve una copia (la primera es la portada). */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from === to) return [...items];
  const copy = [...items];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}
