import { t } from '../i18n/i18n';
import { BillingInterval, BillingStatus, Plan, PlanKey } from '../models/models';
import { options } from './localized';

const MONEY = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
});

/** "$1,199". Los precios son enteros; los cobros con centavos se redondean. */
export const money = (amount: number) => MONEY.format(Math.round(amount));

export const INTERVAL_OPTIONS = options(
  'core.billing.intervals',
  [{ value: 'month' as const }, { value: 'year' as const }],
  ['label'],
);

export const intervalWord = (interval: BillingInterval) =>
  t(interval === 'year' ? 'core.billing.perYear' : 'core.billing.perMonth');

export const seatsLabel = (max: number | null) =>
  max === null ? t('core.billing.unlimitedSeats') : t('core.billing.seatsUpTo', { max });

/** Lo que se ahorra al pagar anual frente a 12 meses. */
export const yearlySaving = (plan: Plan) => plan.prices.month * 12 - plan.prices.year;

/** El API ya manda los planes en español. */
export const localizedPlan = (plan: Plan): Plan => plan;

export const localizedPlans = (plans: Plan[]): Plan[] => plans.map(localizedPlan);

export function planName(plans: Plan[], key: PlanKey): string {
  const plan = plans.find((item) => item.key === key);
  return plan ? localizedPlan(plan).name : key;
}

const RANK: Record<PlanKey, number> = { basico: 0, optica: 1, red: 2 };
export const isUpgrade = (from: PlanKey, to: PlanKey) => RANK[to] > RANK[from];

/** El cobro está apagado y la óptica no paga nada: no hay plan que mostrar ni que elegir. */
export const isFree = (status: BillingStatus) => status.billingEnabled === false && !status.card;

export type BannerTone = 'info' | 'warning' | 'danger';

/**
 * Aviso del estado del plan para Inicio y la pantalla de plan: prueba, cobro fallido, cancelado
 * o vencido. `null` cuando todo está en orden.
 */
export function billingNotice(
  status: BillingStatus,
): { tone: BannerTone; title: string; body: string } | null {
  if (status.billingEnabled === false) return null;
  const days = status.daysLeft ?? 0;
  const inDays = days === 1 ? t('core.billing.tomorrow') : t('core.billing.inDays', { days });
  switch (status.status) {
    case 'expired':
      return {
        tone: 'danger',
        title: t('core.billing.notice.expired.title'),
        body: t('core.billing.notice.expired.body'),
      };
    case 'trialing':
      if (status.autoRenew) return null;
      return {
        tone: days <= 3 ? 'warning' : 'info',
        title:
          days === 0
            ? t('core.billing.notice.trial.titleToday')
            : t('core.billing.notice.trial.title', { when: inDays }),
        body: t('core.billing.notice.trial.body'),
      };
    case 'past_due':
      return {
        tone: 'danger',
        title: t('core.billing.notice.pastDue.title'),
        body: t('core.billing.notice.pastDue.body', {
          when: days === 0 ? t('core.billing.today') : inDays,
        }),
      };
    case 'canceled':
      return {
        tone: 'warning',
        title:
          days === 0
            ? t('core.billing.notice.canceled.titleToday')
            : t('core.billing.notice.canceled.title', { when: inDays }),
        body: t('core.billing.notice.canceled.body'),
      };
    default:
      return null;
  }
}

const BRANDS: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  mc: 'Mastercard',
  american_express: 'American Express',
  amex: 'American Express',
};
export const cardBrand = (brand: string) => BRANDS[brand.toLowerCase()] ?? brand;
