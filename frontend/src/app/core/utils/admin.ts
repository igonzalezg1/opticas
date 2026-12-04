import { t } from '../i18n/i18n';
import { AdminAccount, AdminSubscription } from '../models/admin';
import { PlanKey, SubscriptionStatus } from '../models/models';

const SUBSCRIPTION_TONES: Record<SubscriptionStatus, string> = {
  trialing: 'badge-info',
  active: 'badge-success',
  past_due: 'badge-warning',
  canceled: 'badge-neutral',
  expired: 'badge-danger',
};

export const subscriptionTone = (status: SubscriptionStatus) => SUBSCRIPTION_TONES[status];

export const PLAN_KEYS: PlanKey[] = ['basico', 'optica', 'red'];

export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export interface NewOpticaDraft {
  name: string;
  adminName: string;
  adminEmail: string;
}

export type NewOpticaField = keyof NewOpticaDraft;

/** Campos con error; el API valida igual, esto evita ir y volver por lo evidente. */
export function newOpticaErrors(draft: NewOpticaDraft): NewOpticaField[] {
  const errors: NewOpticaField[] = [];
  const name = draft.name.trim().length;
  if (name < 2 || name > 120) errors.push('name');
  const adminName = draft.adminName.trim().length;
  if (adminName < 2 || adminName > 80) errors.push('adminName');
  if (!isEmail(draft.adminEmail)) errors.push('adminEmail');
  return errors;
}

/** Porcentaje entero de `part` sobre `total`, entre 0 y 100. */
export function percent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((part / total) * 100)));
}

/** "3 dic 2026" en la zona de Ciudad de México, que es la del mes que mide la consola. */
export function adminDate(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Mexico_City',
  })
    .format(new Date(iso))
    .replace(/\./g, '');
}

/** Espera a que dejen de llamarla `wait` ms antes de ejecutar. */
export function debounce<A extends unknown[]>(run: (...args: A) => void, wait: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args: A) => {
    clearTimeout(timer);
    timer = setTimeout(() => run(...args), wait);
  };
}

const DAY_MS = 86_400_000;

/** "3 dic 2026, 4:05 p.m." en la zona de Ciudad de México. */
export function adminDateTime(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Mexico_City',
  })
    .format(new Date(iso))
    .replace(/\./g, '');
}

/** "dic" para la etiqueta de un mes `YYYY-MM`. */
export function monthLabel(month: string): string {
  return new Intl.DateTimeFormat('es-MX', { month: 'short', timeZone: 'UTC' })
    .format(new Date(`${month}-01T00:00:00Z`))
    .replace(/\./g, '');
}

/** Días completos que faltan para `iso`; negativo si ya pasó. */
export function daysUntil(iso: string, now = Date.now()): number {
  return Math.ceil((new Date(iso).getTime() - now) / DAY_MS);
}

/** "Prueba hasta el 3 dic 2026", "Plan Óptica mensual"… lo que resume una suscripción en una línea. */
export function subscriptionLine(subscription: AdminSubscription): string {
  const plan = t('admin.opticas.plans.' + subscription.plan);
  const interval = t('admin.subscription.interval.' + subscription.interval);
  const until = subscription.accessUntil ? adminDate(subscription.accessUntil) : '';
  switch (subscription.state) {
    case 'active':
      return t('admin.subscription.line.active', { plan, interval });
    case 'trialing':
      return until
        ? t('admin.subscription.line.trialing', { until })
        : t('admin.subscription.line.trialingOpen');
    case 'past_due':
      return until
        ? t('admin.subscription.line.pastDue', { until })
        : t('admin.subscription.line.pastDueOpen');
    case 'canceled':
      return t('admin.subscription.line.canceled', { until });
    case 'expired':
      return until
        ? t('admin.subscription.line.expired', { until })
        : t('admin.subscription.line.expiredOpen');
  }
}

/** `YYYY-MM-DD` del día local, para un `<input type="date">`. */
export function dateInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Los cortes de la consola van con el día de Ciudad de México (UTC-6 todo el año). */
export const startOfDay = (dateOnly: string) =>
  new Date(`${dateOnly}T00:00:00-06:00`).toISOString();
export const endOfDay = (dateOnly: string) => new Date(`${dateOnly}T23:59:59-06:00`).toISOString();

export function accountStatus(
  account: Pick<AdminAccount, 'active' | 'approved' | 'emailVerified'>,
): { key: 'inactive' | 'unverified' | 'unapproved' | 'active'; badge: string } {
  if (!account.active) return { key: 'inactive', badge: 'badge-neutral' };
  if (!account.emailVerified) return { key: 'unverified', badge: 'badge-warning' };
  if (!account.approved) return { key: 'unapproved', badge: 'badge-warning' };
  return { key: 'active', badge: 'badge-success' };
}
