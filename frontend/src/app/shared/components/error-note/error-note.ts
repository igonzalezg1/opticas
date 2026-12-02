import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../icon/icon';

/** Mensaje de error en bloque; no pinta nada si `message` está vacío. */
@Component({
  selector: 'app-error-note',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block empty:hidden' },
  template: `@if (message()) {
    <p class="note note-danger animate-fade-in items-center" role="alert">
      <app-icon name="exclamation-circle" class="size-5" />{{ message() }}
    </p>
  }`,
})
export class ErrorNote {
  readonly message = input.required<string>();
}
