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
