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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import {
  InvoiceDetail,
  LensDetail,
  SaleDetail,
  SalePaymentView,
  StoredFileRef,
  Ticket,
} from '../../core/models/money';
import { Auth } from '../../core/services/auth';
import { liveRefresh } from '../../core/services/live-refresh';
import { MoneyApi } from '../../core/services/money-api';
import { Toasts } from '../../core/services/toast';
import { INVOICING_ENABLED } from '../../core/utils/features';
import { apiErrorCode } from '../../core/utils/format';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { formatPhone, pesos } from '../../core/utils/mexico';
import { can, formatDateTime, saleActions } from '../../core/utils/money';
import {
  PaymentLine,
  cashChange,
  hasCashPayment,
  needsPrescriptionFile,
  paymentLinesToPayload,
  prescriptionHasData,
} from '../../core/utils/sales';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { MoneyPrint } from '../../shared/components/money-print/money-print';
import { RxFile } from '../../shared/components/rx-file/rx-file';
import { RxView } from '../../shared/components/rx-view/rx-view';
import { SaleInvoiceForm } from '../../shared/components/sale-invoice-form/sale-invoice-form';
import {
  SalePaymentLines,
  newPaymentLine,
} from '../../shared/components/sale-payment-lines/sale-payment-lines';
import { SaleStatusBadge } from '../../shared/components/sale-status/sale-status';
import { SaleTicket } from '../../shared/components/sale-ticket/sale-ticket';

type SaleModal = 'pay' | 'void' | 'deliver' | 'cancel' | 'convert' | 'lab' | 'notes';

/** Detalle de una venta: partidas, receta, pagos y las acciones que permite su estado. */
@Component({
  selector: 'app-sale-detail',
  imports: [
    FormsModule,
    RouterLink,
    ErrorNote,
    Icon,
    Modal,
    MoneyPrint,
    RxFile,
    RxView,
    SaleInvoiceForm,
    SalePaymentLines,
    SaleStatusBadge,
    SaleTicket,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sale-detail.html',
})
export class SaleDetailPage {
  private readonly api = inject(MoneyApi);
  private readonly auth = inject(Auth);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);

  protected readonly t = t;
  protected readonly invoicing = INVOICING_ENABLED;
  protected readonly pesos = pesos;
  protected readonly formatPhone = formatPhone;

  private readonly params = toSignal(this.route.paramMap);

  protected readonly sale = signal<SaleDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly actionError = signal('');
  protected readonly saving = signal(false);
  protected readonly modal = signal<SaleModal | null>(null);
  protected readonly invoiceOpen = signal(false);
  protected readonly voidTarget = signal<SalePaymentView | null>(null);
  protected readonly ticket = signal<Ticket | null>(null);
  protected readonly ticketLoading = signal(false);
  protected readonly cashClosed = signal(false);
  protected readonly fileError = signal('');

  protected readonly payLines = signal<PaymentLine[]>([]);
  protected readonly convertLines = signal<PaymentLine[]>([]);
  protected cancelReason = '';
  protected notesText = '';
  protected labDraft = { labName: '', promisedOn: '', frameDescription: '', notes: '' };
  protected convertLab = false;

  private readonly role = computed(() => this.auth.user()?.role);
  protected readonly canSell = computed(() => can(this.role(), 'sell'));
  protected readonly canVoid = computed(() => can(this.role(), 'voidPayment'));
  protected readonly canCancelSale = computed(() => can(this.role(), 'cancelSale'));
  protected readonly canManageLab = computed(() => can(this.role(), 'manageLab'));
  protected readonly canInvoice = computed(() => can(this.role(), 'invoices'));
  protected readonly isOwner = computed(() => this.role() === 'owner');

  protected readonly actions = computed(() => {
    const sale = this.sale();
    return sale
      ? saleActions({
          status: sale.status,
          balance: sale.balance,
          deliveredAt: sale.deliveredAt,
          hasInvoice: sale.invoice?.status === 'stamped',
        })
      : null;
  });

  protected readonly zone = computed(() => this.sale()?.branch.timezone ?? 'America/Mexico_City');
  protected readonly hasRx = computed(() => prescriptionHasData(this.sale()?.prescription));
  protected readonly handwrittenRx = computed(
    () => prescriptionHasData(this.sale()?.prescription) && !this.sale()?.examId,
  );
  protected readonly fileMissing = computed(() => {
    const sale = this.sale();
    return (
      !!sale &&
      needsPrescriptionFile({
        prescription: sale.prescription,
        examId: sale.examId,
        fileId: sale.prescriptionFile?.id,
      })
    );
  });
  protected readonly canAttachFile = computed(
    () => this.canSell() && this.sale()?.status !== 'cancelled',
  );
  protected readonly activePayments = computed(
    () => this.sale()?.payments.filter((payment) => !payment.voidedAt) ?? [],
  );
  protected readonly payChange = computed(() => cashChange(this.payLines()));
  protected readonly canPayLab = computed(
    () =>
      this.canManageLab() &&
      !!this.sale() &&
      this.hasRx() &&
      this.sale()!.status !== 'cancelled' &&
      this.sale()!.status !== 'quote',
  );

  constructor() {
    liveRefresh(
      'panel',
      ['sale.updated'],
      () => void this.refresh(),
      (event) => event.saleId === this.sale()?.id,
    );
    effect(() => {
      const id = Number(this.params()?.get('id'));
      if (id) untracked(() => void this.load(id));
    });
  }

  private async refresh(): Promise<void> {
    const id = this.sale()?.id;
    if (!id || this.saving()) return;
    try {
      this.sale.set(await this.api.sale(id));
    } catch {
      return;
    }
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.sale.set(await this.api.sale(id));
    } catch (reason) {
      this.error.set(moneyErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected when(iso: string): string {
    return formatDateTime(iso, this.zone());
  }

  protected lensText(detail: LensDetail | null): string {
    if (!detail) return '';
    return [detail.design, detail.material, ...(detail.treatments ?? []), detail.tint, detail.notes]
      .filter(Boolean)
      .join(' · ');
  }

  protected openModal(modal: SaleModal): void {
    const sale = this.sale();
    if (!sale) return;
    this.actionError.set('');
    this.fileError.set('');
    this.cashClosed.set(false);
    this.cancelReason = '';
    this.notesText = sale.notes ?? '';
    if (modal === 'pay') this.payLines.set([newPaymentLine('cash', sale.balance)]);
    if (modal === 'convert') {
      this.convertLines.set([]);
      this.convertLab = false;
    }
    if (modal === 'lab') {
      const frame = sale.items.find((item) => item.kind === 'frame' || item.kind === 'sunglasses');
      this.labDraft = {
        labName: '',
        promisedOn: '',
        frameDescription: frame?.description ?? '',
        notes: '',
      };
    }
    this.modal.set(modal);
  }

  protected askVoid(payment: SalePaymentView): void {
    this.voidTarget.set(payment);
    this.openModal('void');
  }

  protected closeModal(): void {
    this.modal.set(null);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.actionError.set('');
    try {
      await action();
    } catch (reason) {
      this.cashClosed.set(apiErrorCode(reason) === 'CASH_CLOSED');
      this.actionError.set(moneyErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }

  private async cashIsOpen(sale: SaleDetail, lines: PaymentLine[]): Promise<boolean> {
    if (!hasCashPayment(lines)) return true;
    const cash = await this.api.currentCash(sale.branch.id);
    if (cash) return true;
    this.cashClosed.set(true);
    this.actionError.set(t('sales.errors.CASH_CLOSED'));
    return false;
  }

  protected readonly payValid = computed(() => {
    const sale = this.sale();
    const [line] = this.payLines();
    return !!sale && !!line && line.amount > 0 && line.amount <= sale.balance + 0.001;
  });

  protected pay(): Promise<void> {
    const sale = this.sale();
    const [line] = this.payLines();
    if (!sale || !line || !this.payValid()) return Promise.resolve();
    return this.run(async () => {
      if (!(await this.cashIsOpen(sale, [line]))) return;
      const [payload] = paymentLinesToPayload([line]);
      const change = cashChange([line]);
      this.sale.set(await this.api.addPayment(sale.id, payload));
      this.toasts.success(
        change > 0
          ? `${t('sales.detail.pay.toast')} ${t('sales.pos.summary.change')}: ${pesos(change)}`
          : t('sales.detail.pay.toast'),
      );
      this.closeModal();
    });
  }

  protected voidPayment(): Promise<void> {
    const sale = this.sale();
    const payment = this.voidTarget();
    if (!sale || !payment) return Promise.resolve();
    return this.run(async () => {
      this.sale.set(await this.api.voidPayment(sale.id, payment.id));
      this.closeModal();
    });
  }

  protected deliver(): Promise<void> {
    const sale = this.sale();
    if (!sale) return Promise.resolve();
    return this.run(async () => {
      this.sale.set(await this.api.deliverSale(sale.id, sale.balance > 0 && this.isOwner()));
      this.toasts.success(t('sales.detail.deliver.toast'));
      this.closeModal();
    });
  }

  protected cancel(): Promise<void> {
    const sale = this.sale();
    if (!sale || this.cancelReason.trim().length < 3) return Promise.resolve();
    return this.run(async () => {
      this.sale.set(await this.api.cancelSale(sale.id, this.cancelReason.trim()));
      this.toasts.success(t('sales.detail.cancel.toast'));
      this.closeModal();
    });
  }

  protected async attachFile(file: StoredFileRef | null): Promise<void> {
    const sale = this.sale();
    if (!sale || file?.id === sale.prescriptionFile?.id) return;
    this.fileError.set('');
    try {
      this.sale.set(await this.api.updateSalePrescriptionFile(sale.id, file?.id ?? null));
      if (file) this.toasts.success(t('sales.detail.rxFile.toast'));
    } catch (reason) {
      this.fileError.set(moneyErrorMessage(reason));
      try {
        this.sale.set(await this.api.sale(sale.id));
      } catch {
        this.sale.set({ ...sale });
      }
    }
  }

  private blockedByMissingFile(): boolean {
    if (!this.fileMissing()) return false;
    this.fileError.set(t('sales.detail.rxFile.missing'));
    return true;
  }

  protected convert(): Promise<void> {
    const sale = this.sale();
    if (!sale || this.blockedByMissingFile()) return Promise.resolve();
    return this.run(async () => {
      const lines = this.convertLines();
      if (!(await this.cashIsOpen(sale, lines))) return;
      const payments = paymentLinesToPayload(lines);
      const draft = this.labDraft;
      const converted = await this.api.convertSale(sale.id, {
        ...(payments.length ? { payments } : {}),
        ...(this.convertLab && this.hasRx()
          ? {
              labOrder: {
                ...(draft.labName.trim() ? { labName: draft.labName.trim() } : {}),
                ...(draft.promisedOn ? { promisedOn: draft.promisedOn } : {}),
              },
            }
          : {}),
      });
      this.sale.set(converted);
      this.toasts.success(t('sales.detail.convert.toast', { folio: converted.folio }));
      this.closeModal();
    });
  }

  protected createLab(): Promise<void> {
    const sale = this.sale();
    if (!sale || this.blockedByMissingFile()) return Promise.resolve();
    return this.run(async () => {
      const draft = this.labDraft;
      const order = await this.api.createLabOrder({
        saleId: sale.id,
        ...(draft.labName.trim() ? { labName: draft.labName.trim() } : {}),
        ...(draft.promisedOn ? { promisedOn: draft.promisedOn } : {}),
        ...(draft.frameDescription.trim()
          ? { frameDescription: draft.frameDescription.trim() }
          : {}),
        ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
      });
      this.toasts.success(t('sales.detail.lab.toast', { folio: order.folio }));
      this.closeModal();
      await this.router.navigate(['/panel/lab', order.id]);
    });
  }

  protected saveNotes(): Promise<void> {
    const sale = this.sale();
    if (!sale) return Promise.resolve();
    return this.run(async () => {
      this.sale.set(await this.api.updateSaleNotes(sale.id, this.notesText.trim()));
      this.toasts.success(t('sales.detail.notesModal.toast'));
      this.closeModal();
    });
  }

  protected async printTicket(): Promise<void> {
    const sale = this.sale();
    if (!sale || this.ticketLoading()) return;
    this.ticketLoading.set(true);
    this.actionError.set('');
    try {
      this.ticket.set(await this.api.saleTicket(sale.id));
      setTimeout(() => window.print(), 80);
    } catch (reason) {
      this.actionError.set(moneyErrorMessage(reason));
    } finally {
      this.ticketLoading.set(false);
    }
  }

  protected onInvoiceCreated(invoice: InvoiceDetail): void {
    this.invoiceOpen.set(false);
    void this.router.navigate(['/panel/invoices', invoice.id]);
  }
}
