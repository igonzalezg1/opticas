import { LabOrderStatus, SaleStatus } from '../models/money';
import { UserRole } from '../models/models';
import { INVOICING_ENABLED } from './features';

export type MoneyAction =
  | 'sell'
  | 'voidPayment'
  | 'cancelSale'
  | 'sellAsOther'
  | 'manageLab'
  | 'cash'
  | 'invoices'
  | 'reports'
  | 'commissions';

const ACTION_ROLES: Record<MoneyAction, UserRole[]> = {
  sell: ['owner', 'seller', 'cashier'],
  voidPayment: ['owner', 'cashier'],
  cancelSale: ['owner'],
  sellAsOther: ['owner', 'cashier'],
  manageLab: ['owner', 'lab', 'seller', 'optometrist'],
  cash: ['owner', 'cashier', 'seller'],
  invoices: ['owner', 'cashier'],
  reports: ['owner'],
  commissions: ['owner', 'seller'],
};

export function can(role: UserRole | undefined, action: MoneyAction): boolean {
  if (action === 'invoices' && !INVOICING_ENABLED) return false;
  return !!role && ACTION_ROLES[action].includes(role);
}

export function addDays(day: string, amount: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const result = new Date(Date.UTC(year, month - 1, date + amount));
  return result.toISOString().slice(0, 10);
}

/** Día `YYYY-MM-DD` de hoy en la zona dada. */
export function todayIn(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export type RangePreset = 'today' | 'week' | 'month' | 'lastMonth' | 'custom';

export interface DayRange {
  from: string;
  to: string;
}

export function rangeFor(preset: Exclude<RangePreset, 'custom'>, today: string): DayRange {
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'week') return { from: addDays(today, -6), to: today };
  const monthStart = `${today.slice(0, 8)}01`;
  if (preset === 'month') return { from: monthStart, to: today };
  const lastMonthEnd = addDays(monthStart, -1);
  return { from: `${lastMonthEnd.slice(0, 8)}01`, to: lastMonthEnd };
}

export function daysInRange(range: DayRange): number {
  const from = Date.parse(`${range.from}T00:00:00Z`);
  const to = Date.parse(`${range.to}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000) + 1;
}

export function isValidRange(range: DayRange): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(range.from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(range.to) &&
    range.from <= range.to &&
    daysInRange(range) <= 366
  );
}

export function cashDifference(counted: number | null, expected: number): number | null {
  return counted === null ? null : Math.round((counted - expected) * 100) / 100;
}

const NEXT_LAB_STATUS: Partial<Record<LabOrderStatus, LabOrderStatus>> = {
  ordered: 'in_lab',
  in_lab: 'beveling',
  beveling: 'ready',
  ready: 'delivered',
};

export function nextLabStatus(status: LabOrderStatus): LabOrderStatus | null {
  return NEXT_LAB_STATUS[status] ?? null;
}

export function labStatusIsClosed(status: LabOrderStatus): boolean {
  return status === 'delivered' || status === 'cancelled';
}

export interface SaleActionState {
  canPay: boolean;
  canDeliver: boolean;
  canCancel: boolean;
  canConvert: boolean;
  canInvoice: boolean;
}

export function saleActions(sale: {
  status: SaleStatus;
  balance: number;
  deliveredAt: string | null;
  hasInvoice: boolean;
}): SaleActionState {
  const live = sale.status === 'open' || sale.status === 'paid';
  return {
    canPay: sale.status === 'open' && sale.balance > 0,
    canDeliver: live && !sale.deliveredAt,
    canCancel: sale.status !== 'cancelled',
    canConvert: sale.status === 'quote',
    canInvoice: live && !sale.hasInvoice,
  };
}

/** Altura relativa (0 a 1) de una barra frente al máximo de la serie. */
export function barRatio(value: number, max: number): number {
  return max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
}

/** `1 dic 2026, 14:30` en la zona horaria de la sucursal. */
export function formatDateTime(iso: string, timeZone: string): string {
  const options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  };
  try {
    return new Intl.DateTimeFormat('es-MX', { ...options, timeZone }).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat('es-MX', options).format(new Date(iso));
  }
}

/** `1 dic 2026` en la zona horaria de la sucursal. */
export function formatDay(iso: string, timeZone: string): string {
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
  try {
    return new Intl.DateTimeFormat('es-MX', { ...options, timeZone }).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat('es-MX', options).format(new Date(iso));
  }
}

/** Fecha sin hora (`2026-12-01`) como `1 dic 2026`. */
export function formatLocalDate(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, date)));
}

const RFC_PATTERN = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;

export function isValidRfc(rfc: string): boolean {
  return RFC_PATTERN.test(rfc.trim().toUpperCase());
}

export function isValidPostalCode(code: string): boolean {
  return /^\d{5}$/.test(code.trim());
}

const LAB_BADGE: Record<LabOrderStatus, string> = {
  ordered: 'badge-neutral',
  in_lab: 'badge-info',
  beveling: 'badge-info',
  ready: 'badge-success',
  delivered: 'badge-neutral',
  cancelled: 'badge-danger',
};

export const labStatusBadge = (status: LabOrderStatus): string => LAB_BADGE[status];
