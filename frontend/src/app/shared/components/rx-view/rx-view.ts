import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { Prescription } from '../../../core/models/money';
import {
  formatAxis,
  formatDiopter,
  formatMillimeters,
  prescriptionHasData,
} from '../../../core/utils/sales';

/** Receta de solo lectura: tabla OD/OI y distancias interpupilares. */
@Component({
  selector: 'app-rx-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (hasData()) {
      <div class="overflow-x-auto">
        <table class="w-full min-w-[320px] border-collapse text-left tabular-nums">
          <thead>
            <tr class="over-label">
              <th class="py-1.5 pr-3 font-semibold">{{ t('sales.rx.eye') }}</th>
              <th class="px-2 py-1.5 text-right font-semibold">{{ t('sales.rx.sphere') }}</th>
              <th class="px-2 py-1.5 text-right font-semibold">{{ t('sales.rx.cylinder') }}</th>
              <th class="px-2 py-1.5 text-right font-semibold">{{ t('sales.rx.axis') }}</th>
              <th class="py-1.5 pl-2 text-right font-semibold">{{ t('sales.rx.add') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.key) {
              <tr class="border-t border-line">
                <th class="py-2.5 pr-3 font-semibold" scope="row">
                  {{ t('sales.rx.' + row.key) }}
                </th>
                <td class="px-2 py-2.5 text-right">{{ row.sphere }}</td>
                <td class="px-2 py-2.5 text-right">{{ row.cylinder }}</td>
                <td class="px-2 py-2.5 text-right">{{ row.axis }}</td>
                <td class="py-2.5 pl-2 text-right">{{ row.add }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (distances().length) {
        <dl class="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          @for (entry of distances(); track entry.key) {
            <div class="flex gap-2">
              <dt class="text-muted">{{ t('sales.rx.' + entry.key) }}</dt>
              <dd class="font-semibold tabular-nums">{{ entry.value }}</dd>
            </div>
          }
        </dl>
      }
    } @else {
      <p class="text-muted">{{ t('sales.rx.empty') }}</p>
    }
  `,
})
export class RxView {
  protected readonly t = t;

  readonly rx = input.required<Prescription | null | undefined>();

  protected readonly hasData = computed(() => prescriptionHasData(this.rx()));

  protected readonly rows = computed(() => {
    const rx = this.rx();
    if (!rx) return [];
    return (['od', 'os'] as const).map((key) => ({
      key,
      sphere: formatDiopter(rx[key].sphere),
      cylinder: formatDiopter(rx[key].cylinder),
      axis: formatAxis(rx[key].axis),
      add: formatDiopter(rx[key].add),
    }));
  });

  protected readonly distances = computed(() => {
    const rx = this.rx();
    if (!rx) return [];
    return (['pdFar', 'pdNear', 'pdRight', 'pdLeft', 'fittingHeight'] as const)
      .filter((key) => rx[key] !== null && rx[key] !== undefined)
      .map((key) => ({ key, value: formatMillimeters(rx[key]) }));
  });
}
