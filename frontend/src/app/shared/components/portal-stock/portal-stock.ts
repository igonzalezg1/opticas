import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { t, tCount } from '../../../core/i18n/i18n';
import { AvailabilityStatus } from '../../../core/models/portal';
import { stockLabel } from '../../../core/utils/portal';

@Component({
  selector: 'app-portal-stock',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <span
      class="badge"
      [class.badge-success]="status() === 'available'"
      [class.badge-warning]="status() === 'low'"
      [class.badge-neutral]="status() === 'out'"
    >
      {{ text() }}
    </span>
  `,
})
export class PortalStock {
  readonly status = input.required<AvailabilityStatus>();
  /** Piezas libres; `null` si el producto no lleva existencias. */
  readonly available = input<number | null>(null);

  protected readonly text = computed(() => {
    const label = stockLabel(this.status(), this.available());
    switch (label.key) {
      case 'count':
        return tCount('portal.stock.count', label.count ?? 0);
      case 'left':
        return t('portal.stock.left', { count: label.count ?? 0 });
      case 'last':
        return t('portal.stock.last');
      case 'out':
        return t('portal.stock.out');
      default:
        return t(`portal.availability.${this.status()}`);
    }
  });
}
