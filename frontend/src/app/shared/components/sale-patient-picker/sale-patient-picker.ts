import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../../core/i18n/i18n';
import { PatientOption } from '../../../core/models/money';
import { MoneyApi } from '../../../core/services/money-api';
import { Toasts } from '../../../core/services/toast';
import { INVOICING_ENABLED } from '../../../core/utils/features';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { formatPhone, normalizePhone } from '../../../core/utils/mexico';
import { ErrorNote } from '../error-note/error-note';
import { Icon } from '../icon/icon';

/** Elige al paciente de una venta: busca por nombre o teléfono y da de alta uno con lo mínimo. */
@Component({
  selector: 'app-sale-patient-picker',
  imports: [FormsModule, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './sale-patient-picker.html',
})
export class SalePatientPicker {
  private readonly api = inject(MoneyApi);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly invoicing = INVOICING_ENABLED;
  protected readonly formatPhone = formatPhone;

  readonly patient = model<PatientOption | null>(null);
  readonly prefill = input<{ name: string; phone: string } | null>(null);
  readonly disabled = input(false);

  protected readonly query = signal('');
  protected readonly results = signal<PatientOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly searched = signal(false);
  protected readonly creating = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected form = { firstName: '', lastName: '', phone: '', acceptPrivacy: true };

  private timer: ReturnType<typeof setTimeout> | undefined;
  private generation = 0;

  protected readonly phoneValid = computed(
    () => !this.form.phone.trim() || normalizePhone(this.form.phone) !== null,
  );

  protected onQuery(value: string): void {
    this.query.set(value);
    clearTimeout(this.timer);
    const text = value.trim();
    if (text.length < 2) {
      this.results.set([]);
      this.searched.set(false);
      this.searching.set(false);
      return;
    }
    this.searching.set(true);
    this.timer = setTimeout(() => void this.search(text), 250);
  }

  private async search(text: string): Promise<void> {
    const current = ++this.generation;
    try {
      const page = await this.api.patients(text);
      if (current !== this.generation) return;
      this.results.set(page.items);
      this.searched.set(true);
    } catch (reason) {
      if (current === this.generation) this.error.set(apiErrorMessage(reason));
    } finally {
      if (current === this.generation) this.searching.set(false);
    }
  }

  protected choose(option: PatientOption): void {
    this.patient.set(option);
    this.query.set('');
    this.results.set([]);
    this.searched.set(false);
    this.creating.set(false);
  }

  protected clear(): void {
    this.patient.set(null);
  }

  protected openCreate(): void {
    const prefill = this.prefill();
    const typed = this.query().trim();
    const [first = '', ...rest] = (prefill?.name ?? typed).split(/\s+/);
    this.form = {
      firstName: /\d/.test(first) ? '' : first,
      lastName: rest.join(' '),
      phone: prefill?.phone ?? normalizePhone(typed) ?? '',
      acceptPrivacy: true,
    };
    this.error.set('');
    this.creating.set(true);
  }

  protected async create(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const phone = normalizePhone(this.form.phone);
      const created = await this.api.createPatient({
        firstName: this.form.firstName.trim(),
        ...(this.form.lastName.trim() ? { lastName: this.form.lastName.trim() } : {}),
        ...(phone ? { phone } : {}),
        ...(this.form.acceptPrivacy ? { acceptPrivacy: true } : {}),
      });
      this.toasts.success(t('sales.pos.patient.created'));
      this.choose(created);
    } catch (reason) {
      this.error.set(
        apiErrorCode(reason) === 'PHONE_TAKEN'
          ? t('sales.pos.patient.duplicate')
          : apiErrorMessage(reason),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
