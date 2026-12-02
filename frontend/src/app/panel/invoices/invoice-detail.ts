import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { InvoiceDetail } from '../../core/models/money';
import { Auth } from '../../core/services/auth';
import { MoneyApi } from '../../core/services/money-api';
import { Toasts } from '../../core/services/toast';
import { pesos } from '../../core/utils/mexico';
import { can, formatDateTime } from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { MoneyPrint } from '../../shared/components/money-print/money-print';
import { ZelunkoSeal } from '../../shared/components/zelunko-seal/zelunko-seal';

/** Factura lista para imprimir: emisor, receptor, conceptos, desglose y folio fiscal. */
@Component({
  selector: 'app-invoice-detail',
  imports: [FormsModule, RouterLink, ErrorNote, Icon, Modal, MoneyPrint, ZelunkoSeal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invoice-detail.html',
})
export class InvoiceDetailPage {
  private readonly api = inject(MoneyApi);
  private readonly auth = inject(Auth);
  private readonly route = inject(ActivatedRoute);
  private readonly toasts = inject(Toasts);

  protected readonly t = t;
  protected readonly pesos = pesos;

  private readonly params = toSignal(this.route.paramMap);
  protected readonly invoice = signal<InvoiceDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly actionError = signal('');
  protected readonly saving = signal(false);
  protected readonly cancelOpen = signal(false);
  protected reason = '';

  protected readonly canCancel = computed(
    () => can(this.auth.user()?.role, 'invoices') && this.invoice()?.status === 'stamped',
  );

  constructor() {
    effect(() => {
      const id = Number(this.params()?.get('id'));
      if (id) untracked(() => void this.load(id));
    });
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.invoice.set(await this.api.invoice(id));
    } catch (reason) {
      this.error.set(moneyErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected cancelledOn(invoice: InvoiceDetail): string {
    return invoice.cancelledAt ? formatDateTime(invoice.cancelledAt, 'America/Mexico_City') : '';
  }

  protected openCancel(): void {
    this.reason = '';
    this.actionError.set('');
    this.cancelOpen.set(true);
  }

  protected async cancel(): Promise<void> {
    const invoice = this.invoice();
    if (!invoice || this.saving() || this.reason.trim().length < 3) return;
    this.saving.set(true);
    this.actionError.set('');
    try {
      this.invoice.set(await this.api.cancelInvoice(invoice.id, this.reason.trim()));
      this.toasts.success(t('invoices.cancel.toast'));
      this.cancelOpen.set(false);
    } catch (reason) {
      this.actionError.set(moneyErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }

  protected print(): void {
    window.print();
  }
}
