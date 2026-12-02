import { Column, ColumnOptions } from 'typeorm';

/** PostgreSQL devuelve `numeric` como texto; en el API el dinero siempre es `number` en pesos. */
const moneyTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};

/** Pesos MXN con dos decimales. */
export function MoneyColumn(options: ColumnOptions = {}): PropertyDecorator {
  return Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: moneyTransformer,
    ...options,
  });
}

/** Redondea a centavos para no arrastrar errores de punto flotante. */
export const money = (value: number) => Math.round(value * 100) / 100;

/** Tasa general de IVA. Los precios se capturan y se muestran con IVA incluido. */
export const IVA_RATE = 0.16;

/** Desglosa un total con IVA incluido. */
export function splitTax(total: number): { subtotal: number; tax: number } {
  const subtotal = money(total / (1 + IVA_RATE));
  return { subtotal, tax: money(total - subtotal) };
}
