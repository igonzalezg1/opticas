import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { SaleStatus } from '../../../core/models/money';

const BADGE: Record<SaleStatus, string> = {
  quote: 'badge-neutral',
  open: 'badge-warning',
  paid: 'badge-success',
  cancelled: 'badge-danger',
};

@Component({
  selector: 'app-sale-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `<span class="badge" [class]="tone()">{{ label() }}</span>`,
})
export class SaleStatusBadge {
  readonly status = input.required<SaleStatus>();

  protected readonly tone = computed(() => BADGE[this.status()]);
  protected readonly label = computed(() => t(`sales.status.${this.status()}`));
}
