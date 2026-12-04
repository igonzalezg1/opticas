import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { apiErrorMessage } from '../../../core/utils/format';
import { ErrorNote } from '../error-note/error-note';

/** Eliminar la cuenta propia: explica qué pasa, pide la contraseña y avisa al terminar. */
@Component({
  selector: 'app-delete-account',
  imports: [ErrorNote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="card p-5">
      <h2 class="h-app-3">{{ t('account.delete.title') }}</h2>
      <p class="mt-1 text-[15px] text-muted">{{ warning() }}</p>
      @if (open()) {
        <form class="mt-4" (submit)="$event.preventDefault(); confirm()" novalidate>
          <label class="field-label" for="delete-account-password">
            {{ t('account.delete.password') }}
          </label>
          <input
            id="delete-account-password"
            type="password"
            class="field"
            autocomplete="current-password"
            [value]="password()"
            (input)="password.set($any($event.target).value)"
          />
          <app-error-note [message]="error()" class="mt-4" />
          <div class="mt-4 flex flex-wrap gap-3">
            <button type="submit" class="btn btn-danger" [disabled]="!password() || deleting()">
              {{ deleting() ? t('account.delete.deleting') : t('account.delete.confirm') }}
            </button>
            <button type="button" class="btn btn-ghost" [disabled]="deleting()" (click)="close()">
              {{ t('account.delete.cancel') }}
            </button>
          </div>
        </form>
      } @else {
        <button type="button" class="btn btn-ghost mt-4 text-danger" (click)="open.set(true)">
          {{ t('account.delete.open') }}
        </button>
      }
    </div>
  `,
})
export class DeleteAccount {
  readonly warning = input.required<string>();
  /** Llama al API con la contraseña; cada sesión (panel o portal) usa su propio cliente. */
  readonly request = input.required<(password: string) => Promise<unknown>>();
  readonly deleted = output<void>();

  protected readonly t = t;
  protected readonly open = signal(false);
  protected readonly password = signal('');
  protected readonly deleting = signal(false);
  protected readonly error = signal('');

  protected close(): void {
    this.open.set(false);
    this.password.set('');
    this.error.set('');
  }

  protected async confirm(): Promise<void> {
    if (!this.password() || this.deleting()) return;
    this.deleting.set(true);
    this.error.set('');
    try {
      await this.request()(this.password());
      this.deleted.emit();
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.deleting.set(false);
    }
  }
}
