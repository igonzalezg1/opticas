import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { Icon } from '../icon/icon';

/**
 * Casilla con etiqueta y ayuda opcional; toda la fila es clicable.
 *
 *   <app-checkbox label="Fuma" [(checked)]="smoker" />
 */
@Component({
  selector: 'app-checkbox',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <button
      type="button"
      role="checkbox"
      [attr.aria-checked]="checked()"
      class="flex min-h-11 w-full cursor-pointer items-center gap-3 text-left"
      (click)="checked.set(!checked())"
    >
      <span
        class="flex size-6 shrink-0 items-center justify-center rounded-md border-[1.5px] transition-colors duration-150"
        [class]="
          checked()
            ? 'border-brand bg-brand text-white'
            : invalid()
              ? 'border-danger bg-card'
              : 'border-line-strong bg-card'
        "
      >
        @if (checked()) {
          <app-icon name="check" class="size-4" />
        }
      </span>
      <span class="min-w-0 flex-1">
        <span class="block text-[15px]" [class.font-semibold]="checked()">{{ label() }}</span>
        @if (hint()) {
          <span class="block text-[13px] text-muted">{{ hint() }}</span>
        }
      </span>
    </button>
  `,
})
export class Checkbox {
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly checked = model(false);
  readonly invalid = input(false);
}
