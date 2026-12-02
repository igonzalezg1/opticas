import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { Icon } from '../icon/icon';

export interface SegmentedOption<T> {
  value: T;
  label: string;
  icon?: string;
}

/**
 * Selector de pestañas u opciones excluyentes.
 *
 *   <app-segmented [options]="TABS" [(value)]="tab" label="Sección del expediente" />
 */
@Component({
  selector: 'app-segmented',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      class="flex gap-1 rounded-xl bg-sunken p-1"
      role="tablist"
      [attr.aria-label]="label() || null"
    >
      @for (option of options(); track option.value) {
        <button
          type="button"
          role="tab"
          [attr.aria-selected]="option.value === value()"
          class="flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] px-3 text-muted transition duration-150 aria-selected:bg-card aria-selected:font-semibold aria-selected:text-fg aria-selected:shadow-card"
          [class]="small() ? 'min-h-8 text-[13px]' : 'min-h-10 text-sm'"
          (click)="value.set(option.value)"
        >
          @if (option.icon) {
            <app-icon [name]="option.icon" class="size-4" />
          }
          <span class="truncate">{{ option.label }}</span>
        </button>
      }
    </div>
  `,
})
export class Segmented<T extends string | number> {
  readonly options = input.required<readonly SegmentedOption<T>[]>();
  /** `null`: ninguna opción elegida todavía. */
  readonly value = model<T | null>(null);
  readonly label = input('');
  readonly small = input(false);
}
