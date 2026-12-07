import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { t } from '../../core/i18n/i18n';
import { BillingInterval, BillingStatus, Plan, PlanCatalog } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { Toasts } from '../../core/services/toast';
import {
  billingNotice,
  cardBrand,
  INTERVAL_OPTIONS,
  intervalWord,
  isFree,
  isUpgrade,
  localizedPlans,
  money,
  planName,
  seatsLabel,
} from '../../core/utils/billing';
import { longDate } from '../../core/utils/dates';
import { takePendingPlan } from '../../core/utils/pending-plan';
import { apiErrorMessage } from '../../core/utils/format';
import { BillingNotice } from '../../shared/components/billing-notice/billing-notice';
import { ConektaCard } from '../../shared/components/conekta-card/conekta-card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { Segmented } from '../../shared/components/segmented/segmented';

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

const STATUS: Record<BillingStatus['status'], { labelKey: string; badge: string }> = {
  trialing: { labelKey: 'billing.status.trialing', badge: 'badge-info' },
  active: { labelKey: 'billing.status.active', badge: 'badge-success' },
  past_due: { labelKey: 'billing.status.pastDue', badge: 'badge-danger' },
  canceled: { labelKey: 'billing.status.canceled', badge: 'badge-warning' },
  expired: { labelKey: 'billing.status.expired', badge: 'badge-danger' },
};

const periodWord = (interval: BillingInterval) =>
  t(interval === 'year' ? 'billing.yearly' : 'billing.monthly');

/** Lo que se está pagando: alta con un plan o solo cambiar la tarjeta. */
type Checkout = { kind: 'subscribe'; plan: Plan; interval: BillingInterval } | { kind: 'card' };

/**
 * Plan y facturación: estado de la prueba o del plan, cuentas usadas, tarjeta, cobros y, para el
 * administrador, contratar, cambiar de plan, cambiar la tarjeta o cancelar. La tarjeta se captura
 * con el formulario de Conekta.
 */
@Component({
  selector: 'app-billing',
  imports: [BillingNotice, ConektaCard, ErrorNote, Icon, Modal, Segmented],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './billing.html',
})
export class BillingPage {
  private readonly api = inject(Api);
  private readonly toasts = inject(Toasts);
  private readonly auth = inject(Auth);

  protected readonly t = t;

  protected readonly isAdmin = computed(() => this.auth.user()?.role === 'owner');

  protected readonly catalog = signal<PlanCatalog | null>(null);
  protected readonly status = signal<BillingStatus | null>(null);
  protected readonly interval = signal<BillingInterval | null>('month');
  protected readonly checkout = signal<Checkout | null>(null);
  protected readonly confirm = signal<{ plan: Plan; interval: BillingInterval } | null>(null);
  protected readonly cancelOpen = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly loadError = signal('');

  protected readonly intervalOptions = INTERVAL_OPTIONS;
  protected readonly money = money;
  protected readonly intervalWord = intervalWord;
  protected readonly cardBrand = cardBrand;
  protected readonly Math = Math;

  protected readonly chosenInterval = computed<BillingInterval>(() => this.interval() ?? 'month');

  /** Hay suscripción en Conekta a la que se le puede cambiar el plan. */
  protected readonly subscribed = computed(() => {
    const status = this.status();
    return !!status && !!status.card && status.status !== 'canceled' && status.status !== 'expired';
  });

  /** Todo lo que pinta la vista principal, ya calculado. */
  protected readonly view = computed(() => {
    const raw = this.catalog();
    const status = this.status();
    if (!raw || !status) return null;
    const catalog = { ...raw, plans: localizedPlans(raw.plans) };
    const current = catalog.plans.find((plan) => plan.key === status.plan) ?? catalog.plans[0];
    const seatsMax = status.seats.max;
    const seatsShare = seatsMax ? Math.min(1, status.seats.used / seatsMax) : 0;
    const scheduled =
      status.nextPlan !== status.plan || status.nextInterval !== status.interval
        ? `${planName(catalog.plans, status.nextPlan)} ${periodWord(status.nextInterval)}`
        : null;
    return {
      catalog,
      status,
      current,
      free: isFree(status),
      look: STATUS[status.status],
      notice: billingNotice(status),
      seatsMax,
      seatsShare,
      scheduled,
      trialEnds: longDate(status.trialEndsAt, TZ),
      paidUntil: status.paidUntil ? longDate(status.paidUntil, TZ) : null,
      charges: status.charges.map((charge) => ({
        ...charge,
        when: longDate(charge.createdAt, TZ),
      })),
    };
  });

  /** Tarjetas de plan para el periodo elegido. */
  protected readonly planCards = computed(() => {
    const view = this.view();
    if (!view) return [];
    const { status, catalog } = view;
    const interval = this.chosenInterval();
    const subscribed = this.subscribed();
    return catalog.plans.map((plan) => {
      const isCurrent =
        subscribed && plan.key === status.nextPlan && interval === status.nextInterval;
      const price = plan.prices[interval];
      return {
        plan,
        isCurrent,
        tooSmall: plan.maxSeats !== null && status.seats.used > plan.maxSeats,
        label: subscribed
          ? isUpgrade(status.plan, plan.key)
            ? t('billing.plans.upgrade')
            : t('billing.plans.switchTo')
          : t('billing.plans.choose'),
        price,
        monthly: interval === 'year' ? money(price / 12) : null,
        features: [seatsLabel(plan.maxSeats), ...plan.features.slice(1)],
        canChoose: this.isAdmin() && (catalog.simulated || !!catalog.publicKey) && !isCurrent,
      };
    });
  });

  /** Resumen del pago: si aún quedan días de prueba (o pagados), el primer cobro es al terminar. */
  protected readonly checkoutSummary = computed(() => {
    const checkout = this.checkout();
    const status = this.status();
    if (!checkout || checkout.kind !== 'subscribe' || !status) return null;
    const { interval } = checkout;
    const plan = this.localizedPlan(checkout.plan);
    const until =
      status.status === 'trialing' || status.status === 'canceled'
        ? status.paidUntil && status.paidUntil > status.trialEndsAt
          ? status.paidUntil
          : status.trialEndsAt
        : null;
    const later = !!until && new Date(until).getTime() > Date.now() + 60_000;
    const every = t(interval === 'year' ? 'billing.everyYear' : 'billing.everyMonth');
    return {
      title: t('billing.checkout.planTitle', { plan: plan.name, period: periodWord(interval) }),
      price: money(plan.prices[interval]),
      text: later
        ? t('billing.checkout.later', { date: longDate(until!, TZ), every })
        : t('billing.checkout.now', { every }),
    };
  });

  /** Qué pasa al confirmar el cambio de plan. */
  protected readonly changeSummary = computed(() => {
    const confirm = this.confirm();
    const view = this.view();
    if (!confirm || !view) return null;
    const { interval } = confirm;
    const plan = this.localizedPlan(confirm.plan);
    const { status, current } = view;
    const upgradeNow = isUpgrade(status.plan, plan.key) && interval === status.interval;
    const when = view.paidUntil ?? t('billing.change.nextRenewal');
    const price = money(plan.prices[interval]);
    return {
      title: t('billing.change.modalTitle', { plan: plan.name }),
      line: t('billing.change.line', {
        from: current.name,
        to: plan.name,
        period: periodWord(interval),
        price,
        interval: intervalWord(interval),
      }),
      text: upgradeNow
        ? status.status === 'active'
          ? t('billing.change.upgradeActive', { when, price })
          : t('billing.change.upgradeTrial', { when })
        : t('billing.change.downgrade', { plan: current.name, when }),
    };
  });

  private localizedPlan(plan: Plan): Plan {
    return localizedPlans([plan])[0];
  }

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loadError.set('');
    try {
      const [plans, billing] = await Promise.all([this.api.plans(), this.api.billing()]);
      this.catalog.set(plans);
      this.status.set(billing);
      this.interval.set(billing.nextInterval);
      this.openPendingPlan();
    } catch (reason) {
      this.loadError.set(apiErrorMessage(reason));
    }
  }

  private openPendingPlan(): void {
    const pending = takePendingPlan();
    if (!pending || this.view()?.free) return;
    this.interval.set(pending.interval);
    const card = this.planCards().find((item) => item.plan.key === pending.plan);
    if (card?.canChoose) this.choose(card.plan);
  }

  private async run(action: () => Promise<BillingStatus>, done: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      this.status.set(await action());
      this.checkout.set(null);
      this.confirm.set(null);
      this.cancelOpen.set(false);
      this.toasts.success(done);
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.busy.set(false);
    }
  }

  protected onToken(tokenId: string): void {
    const checkout = this.checkout();
    if (!checkout) return;
    if (checkout.kind === 'card') {
      void this.run(() => this.api.updateCard(tokenId), t('billing.toast.cardUpdated'));
    } else {
      const { plan, interval } = checkout;
      void this.run(
        () => this.api.subscribe({ plan: plan.key, interval, tokenId }),
        t('billing.toast.subscribed', { plan: this.localizedPlan(plan).name }),
      );
    }
  }

  protected choose(plan: Plan): void {
    this.error.set('');
    const interval = this.chosenInterval();
    if (this.subscribed()) this.confirm.set({ plan, interval });
    else {
      this.checkout.set({ kind: 'subscribe', plan, interval });
      window.scrollTo({ top: 0 });
    }
  }

  protected changeCard(): void {
    this.error.set('');
    this.checkout.set({ kind: 'card' });
    window.scrollTo({ top: 0 });
  }

  protected openCancel(): void {
    this.error.set('');
    this.cancelOpen.set(true);
  }

  protected confirmChange(): void {
    const confirm = this.confirm();
    if (!confirm) return;
    void this.run(
      () => this.api.changePlan({ plan: confirm.plan.key, interval: confirm.interval }),
      t('billing.toast.planChanged'),
    );
  }

  protected cancel(): void {
    void this.run(() => this.api.cancelSubscription(), t('billing.toast.canceled'));
  }
}
