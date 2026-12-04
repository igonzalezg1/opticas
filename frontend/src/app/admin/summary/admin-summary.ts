import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t, tCount } from '../../core/i18n/i18n';
import { AdminSummary } from '../../core/models/admin';
import { AdminApi } from '../../core/services/admin-api';
import {
  adminDate,
  daysUntil,
  monthLabel,
  percent,
  subscriptionLine,
} from '../../core/utils/admin';
import { money } from '../../core/utils/billing';
import { apiErrorMessage } from '../../core/utils/format';
import { pesos } from '../../core/utils/mexico';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { StackedBars } from '../../shared/components/charts/stacked-bars';
import { Icon } from '../../shared/components/icon/icon';

@Component({
  selector: 'app-admin-summary',
  imports: [RouterLink, ErrorNote, Icon, StackedBars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-summary.html',
})
export class AdminSummaryPage {
  private readonly api = inject(AdminApi);
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly pesos = pesos;
  protected readonly money = money;
  protected readonly adminDate = adminDate;
  protected readonly subscriptionLine = subscriptionLine;
  protected readonly chartParts = [{ key: 'value', color: 'var(--color-brand)' }];

  protected readonly summary = signal<AdminSummary | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly bars = computed(() => {
    const opticas = this.summary()?.opticas;
    if (!opticas) return [];
    return [
      {
        key: 'active',
        count: opticas.active,
        total: opticas.total,
        width: percent(opticas.active, opticas.total),
      },
      {
        key: 'published',
        count: opticas.published,
        total: opticas.total,
        width: percent(opticas.published, opticas.total),
      },
    ];
  });

  protected readonly stats = computed(() => {
    const business = this.summary()?.business;
    const opticas = this.summary()?.opticas;
    if (!business || !opticas) return [];
    return [
      {
        icon: 'arrow-trending-up',
        label: t('admin.summary.stats.mrr'),
        value: money(business.mrr),
        hint: tCount('admin.summary.stats.mrrHint', business.subscriptions.active),
      },
      {
        icon: 'banknotes',
        label: t('admin.summary.stats.revenue'),
        value: money(business.revenue.month),
        hint: t('admin.summary.stats.revenueHint', {
          previous: money(business.revenue.previous),
          total: money(business.revenue.total),
        }),
      },
      {
        icon: 'building-storefront',
        label: t('admin.summary.stats.opticas'),
        value: String(opticas.total),
        hint: tCount('admin.summary.stats.opticasHint', business.newOpticas30),
      },
      {
        icon: 'clock',
        label: t('admin.summary.stats.trials'),
        value: String(business.subscriptions.trialing),
        hint: t('admin.summary.stats.trialsHint', {
          expired: business.subscriptions.expired,
          pastDue: business.subscriptions.past_due,
        }),
      },
    ];
  });

  protected readonly revenueColumns = computed(() =>
    (this.summary()?.business.months ?? []).map((row) => ({
      label: monthLabel(row.month),
      values: { value: row.revenue },
    })),
  );
  protected readonly opticaColumns = computed(() =>
    (this.summary()?.business.months ?? []).map((row) => ({
      label: monthLabel(row.month),
      values: { value: row.opticas },
    })),
  );

  protected endsIn(iso: string | null): string {
    if (!iso) return '';
    const days = daysUntil(iso);
    if (days < 0) return t('admin.summary.endsIn.past');
    if (days <= 0) return t('admin.summary.endsIn.today');
    return tCount('admin.summary.endsIn', days);
  }

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.summary.set(await this.api.summary());
    } catch (reason) {
      this.error.set(apiErrorMessage(reason) || t('admin.summary.error'));
    } finally {
      this.loading.set(false);
    }
  }
}
