import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t, tCount } from '../../../core/i18n/i18n';
import { CashSessionDetail, PAYMENT_METHODS } from '../../../core/models/money';
import { pesos } from '../../../core/utils/mexico';
import { formatDateTime } from '../../../core/utils/money';

/** Totales, entradas, salidas y pagos de una caja, abierta o cerrada. */
@Component({
  selector: 'app-money-cash-summary',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './money-cash-summary.html',
})
export class MoneyCashSummary {
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly pesos = pesos;
  protected readonly methods = PAYMENT_METHODS;

  readonly session = input.required<CashSessionDetail>();
  readonly zone = input('America/Mexico_City');
  readonly links = input(true);

  protected readonly cashPayments = computed(() => this.session().totals.byMethod.cash ?? 0);

  protected readonly differenceText = computed(() => {
    const difference = this.session().difference;
    if (difference === null) return '';
    if (difference < 0)
      return t('cash.summary.differenceShort', { amount: pesos(Math.abs(difference)) });
    if (difference > 0) return t('cash.summary.differenceOver', { amount: pesos(difference) });
    return t('cash.summary.differenceZero');
  });

  protected when(iso: string): string {
    return formatDateTime(iso, this.zone());
  }
}
