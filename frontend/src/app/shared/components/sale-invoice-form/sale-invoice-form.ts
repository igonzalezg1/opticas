import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { t } from '../../../core/i18n/i18n';
import { InvoiceCatalogs, InvoiceDetail, SaleDetail } from '../../../core/models/money';
import { MoneyApi } from '../../../core/services/money-api';
import { apiErrorCode } from '../../../core/utils/format';
import { isValidPostalCode, isValidRfc } from '../../../core/utils/money';
import { moneyErrorMessage } from '../../../core/utils/money-errors';
import { ErrorNote } from '../error-note/error-note';
import { Modal } from '../modal/modal';

const emptyForm = () => ({
  rfc: '',
  legalName: '',
  taxRegime: '',
  cfdiUse: '',
  postalCode: '',
  paymentForm: '',
  paymentMethod: '' as '' | 'PUE' | 'PPD',
  saveReceiver: false,
});

/** Formulario para facturar una venta: receptor, catálogos del SAT y forma de pago. */
@Component({
  selector: 'app-sale-invoice-form',
  imports: [FormsModule, RouterLink, ErrorNote, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sale-invoice-form.html',
})
export class SaleInvoiceForm {
  private readonly api = inject(MoneyApi);
  protected readonly t = t;

  readonly open = input.required<boolean>();
  readonly sale = input.required<SaleDetail>();
  readonly closed = output<void>();
  readonly created = output<InvoiceDetail>();

  protected readonly catalogs = signal<InvoiceCatalogs | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly fiscalRequired = signal(false);
  protected readonly touched = signal(false);
  protected form = emptyForm();

  protected readonly rfcValid = computed(() => !this.touched() || isValidRfc(this.form.rfc));
  protected readonly postalValid = computed(
    () => !this.touched() || isValidPostalCode(this.form.postalCode),
  );

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => void this.prepare());
    });
  }

  private async prepare(): Promise<void> {
    this.form = emptyForm();
    this.error.set('');
    this.fiscalRequired.set(false);
    this.touched.set(false);
    this.loading.set(true);
    try {
      const patientId = this.sale().patient?.id;
      const [catalogs, patient] = await Promise.all([
        this.catalogs() ?? this.api.invoiceCatalogs(),
        patientId ? this.api.patient(patientId) : Promise.resolve(null),
      ]);
      this.catalogs.set(catalogs);
      const fiscal = patient?.fiscal;
      if (fiscal) {
        this.form = { ...this.form, ...fiscal };
      } else {
        this.form.cfdiUse = 'S01';
        if (patient) this.form.saveReceiver = true;
      }
    } catch (reason) {
      this.error.set(moneyErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected readonly canSave = computed(() => !!this.sale().patient);

  protected async submit(): Promise<void> {
    this.touched.set(true);
    const form = this.form;
    if (
      this.saving() ||
      !isValidRfc(form.rfc) ||
      !isValidPostalCode(form.postalCode) ||
      form.legalName.trim().length < 2 ||
      !form.taxRegime ||
      !form.cfdiUse
    ) {
      return;
    }
    this.saving.set(true);
    this.error.set('');
    try {
      const invoice = await this.api.createInvoice({
        saleId: this.sale().id,
        receiver: {
          rfc: form.rfc.trim().toUpperCase(),
          legalName: form.legalName.trim(),
          taxRegime: form.taxRegime,
          cfdiUse: form.cfdiUse,
          postalCode: form.postalCode.trim(),
        },
        ...(form.paymentForm ? { paymentForm: form.paymentForm } : {}),
        ...(form.paymentMethod ? { paymentMethod: form.paymentMethod } : {}),
        ...(form.saveReceiver && this.canSave() ? { saveReceiver: true } : {}),
      });
      this.created.emit(invoice);
    } catch (reason) {
      this.fiscalRequired.set(apiErrorCode(reason) === 'FISCAL_REQUIRED');
      this.error.set(moneyErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }
}
