import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { Icon } from '../icon/icon';

/**
 * Diálogo: hoja inferior en teléfono y panel centrado en escritorio. El velo entra en 200 ms y
 * el panel sube 24 px en 280 ms. Se cierra con Escape, con la X o tocando fuera.
 *
 *   <app-modal [open]="editing()" title="Diagnóstico" (closed)="editing.set(false)">
 *     …contenido…
 *     <div modal-footer class="flex justify-end gap-2">…botones…</div>
 *   </app-modal>
 */
@Component({
  selector: 'app-modal',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Un manejador que devuelve `false` hace que Angular llame a preventDefault(): por eso son
  // métodos sin valor de retorno y no expresiones con `&&`.
  host: { '(document:keydown.escape)': 'onEscape()' },
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 z-50 flex items-end justify-center bg-brand-strong/50 sm:items-center sm:p-6"
        animate.enter="overlay-in"
        animate.leave="overlay-out"
        (click)="onBackdrop($event)"
      >
        <div
          class="overlay-panel flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-card shadow-pop sm:max-h-[88dvh] sm:rounded-3xl"
          [class]="
            size() === 'lg'
              ? 'sm:max-w-[760px]'
              : size() === 'sm'
                ? 'sm:max-w-[400px]'
                : 'sm:max-w-[520px]'
          "
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="title() || null"
        >
          <header class="flex items-start justify-between gap-4 px-5 pt-5 pb-3 sm:px-6 sm:pt-6">
            <div class="min-w-0">
              @if (title()) {
                <h2 class="h-app-2">{{ title() }}</h2>
              }
              @if (subtitle()) {
                <p class="mt-1 text-sm text-muted">{{ subtitle() }}</p>
              }
            </div>
            <button
              type="button"
              class="icon-btn -mt-1 -mr-2 bg-surface"
              [attr.aria-label]="t('common.close')"
              (click)="closed.emit()"
            >
              <app-icon name="x-mark" class="size-5" />
            </button>
          </header>
          <div class="min-h-0 flex-1 overflow-y-auto px-5 pb-5 sm:px-6 sm:pb-6">
            <ng-content />
          </div>
          <div class="border-t border-line px-5 py-4 empty:hidden sm:px-6">
            <ng-content select="[modal-footer]" />
          </div>
        </div>
      </div>
    }
  `,
})
export class Modal {
  protected readonly t = t;

  readonly open = input.required<boolean>();
  readonly title = input('');
  readonly subtitle = input('');
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly closed = output<void>();

  protected onEscape(): void {
    if (this.open()) this.closed.emit();
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closed.emit();
  }
}
