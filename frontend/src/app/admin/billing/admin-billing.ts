import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { t } from '../../core/i18n/i18n';
import { BillingSwitch } from '../../core/models/admin';
import { AdminApi } from '../../core/services/admin-api';
import { Toasts } from '../../core/services/toast';
import { apiErrorMessage } from '../../core/utils/format';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Modal } from '../../shared/components/modal/modal';

@Component({
  selector: 'app-admin-billing',
  imports: [ErrorNote, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-billing.html',
})
export class AdminBillingPage {
  private readonly api = inject(AdminApi);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;

  protected readonly state = signal<BillingSwitch | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly confirming = signal(false);
  protected readonly dialogError = signal('');

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.state.set(await this.api.billing());
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected openConfirm(): void {
    this.dialogError.set('');
    this.confirming.set(true);
  }

  protected async confirm(): Promise<void> {
    const current = this.state();
    if (!current || this.busy()) return;
    this.busy.set(true);
    this.dialogError.set('');
    try {
      this.state.set(await this.api.setBilling(!current.enabled));
      this.confirming.set(false);
      this.toasts.success(t('admin.billing.changed'));
    } catch (reason) {
      this.dialogError.set(apiErrorMessage(reason));
    } finally {
      this.busy.set(false);
    }
  }

  protected changedText(state: BillingSwitch): string {
    if (!state.changedAt) return t('admin.billing.neverChanged');
    const when = new Intl.DateTimeFormat('es-MX', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'America/Mexico_City',
    }).format(new Date(state.changedAt));
    return t('admin.billing.changedBy', { who: state.changedBy ?? '', when });
  }
}
