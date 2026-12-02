import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../../core/i18n/i18n';
import { DayRange, RangePreset, isValidRange, rangeFor } from '../../../core/utils/money';

const PRESETS: RangePreset[] = ['today', 'week', 'month', 'lastMonth', 'custom'];

/** Periodo de un reporte: atajos (hoy, 7 días, este mes, mes pasado) o fechas a mano. */
@Component({
  selector: 'app-money-range',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex flex-wrap gap-2" role="group" [attr.aria-label]="t('reports.range.label')">
      @for (preset of presets; track preset) {
        <button
          type="button"
          class="chip"
          [attr.aria-pressed]="active() === preset"
          (click)="choose(preset)"
        >
          {{ t('reports.range.' + preset) }}
        </button>
      }
    </div>
    @if (active() === 'custom') {
      <div class="mt-3 grid max-w-md grid-cols-2 gap-3">
        <div>
          <label class="field-label" for="range-from">{{ t('reports.range.from') }}</label>
          <input
            id="range-from"
            class="field"
            type="date"
            [ngModel]="range().from"
            (ngModelChange)="range.set({ from: $event, to: range().to })"
          />
        </div>
        <div>
          <label class="field-label" for="range-to">{{ t('reports.range.to') }}</label>
          <input
            id="range-to"
            class="field"
            type="date"
            [ngModel]="range().to"
            (ngModelChange)="range.set({ from: range().from, to: $event })"
          />
        </div>
      </div>
      @if (!valid()) {
        <p class="field-error">{{ t('reports.range.invalid') }}</p>
      }
    }
  `,
})
export class MoneyRange {
  protected readonly t = t;
  protected readonly presets = PRESETS;

  readonly range = model.required<DayRange>();
  readonly today = input.required<string>();
  readonly active = signal<RangePreset>('month');

  protected readonly valid = computed(() => isValidRange(this.range()));

  protected choose(preset: RangePreset): void {
    this.active.set(preset);
    if (preset !== 'custom') this.range.set(rangeFor(preset, this.today()));
  }
}
