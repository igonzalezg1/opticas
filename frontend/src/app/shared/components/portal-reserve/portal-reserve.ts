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
import {
  AvailabilityStatus,
  PublicBranch,
  PublicOpticaProfile,
  PublicProduct,
  PublicReservation,
} from '../../../core/models/portal';
import { CustomerAuth } from '../../../core/services/customer-auth';
import { PortalApi } from '../../../core/services/portal-api';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { formatPhone, pesos } from '../../../core/utils/mexico';
import {
  branchAddress,
  deadlineText,
  mapsLink,
  reservationDeadline,
  reserveReturnUrl,
  stateTimezone,
} from '../../../core/utils/portal';
import { ErrorNote } from '../error-note/error-note';
import { Icon } from '../icon/icon';
import { Modal } from '../modal/modal';
import { PortalPrivacyCheck } from '../portal-privacy-check/portal-privacy-check';
import { PortalStock } from '../portal-stock/portal-stock';

type Step = 'branch' | 'confirm' | 'done';

interface BranchOption {
  id: number;
  name: string;
  status: AvailabilityStatus;
  available: number | null;
  branch: PublicBranch | null;
}

/** Hoja para apartar un lente sin salir de la página: sucursal y confirmación con la cuenta. */
@Component({
  selector: 'app-portal-reserve',
  imports: [FormsModule, RouterLink, ErrorNote, Icon, Modal, PortalPrivacyCheck, PortalStock],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './portal-reserve.html',
})
export class PortalReserve {
  private readonly api = inject(PortalApi);
  protected readonly auth = inject(CustomerAuth);

  protected readonly t = t;
  protected readonly pesos = pesos;
  protected readonly formatPhone = formatPhone;
  protected readonly addressLine = branchAddress;
  protected readonly mapsLink = mapsLink;

  readonly open = input.required<boolean>();
  readonly product = input.required<PublicProduct>();
  readonly optica = input<PublicOpticaProfile | null>(null);
  readonly closed = output<void>();
  readonly outOfStock = output<void>();
  readonly askInstead = output<void>();

  protected readonly step = signal<Step>('branch');
  protected readonly branchId = signal<number | null>(null);
  protected readonly privacy = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly submitted = signal(false);
  protected readonly result = signal<PublicReservation | null>(null);
  protected readonly limitReached = signal(false);
  protected readonly phoneMissing = signal(false);

  protected note = '';

  protected readonly returnUrl = computed(() => reserveReturnUrl(this.product().id));
  protected readonly returnParams = computed(() => ({ returnUrl: this.returnUrl() }));
  protected readonly profileParams = computed(() => ({ returnUrl: this.returnUrl() }));
  protected readonly holdHours = computed(() => this.optica()?.reservationHours ?? 48);

  protected readonly options = computed<BranchOption[]>(() =>
    this.product()
      .availability.filter((item) => item.status !== 'out')
      .map((item) => ({
        id: item.branchId,
        name: item.branchName,
        status: item.status,
        available: item.available,
        branch: this.optica()?.branches.find((branch) => branch.id === item.branchId) ?? null,
      })),
  );

  protected readonly selected = computed(
    () => this.options().find((option) => option.id === this.branchId()) ?? null,
  );

  protected readonly deadline = computed(() => {
    const option = this.selected();
    if (!option) return '';
    return deadlineText(
      reservationDeadline(this.holdHours(), Date.now()),
      stateTimezone(option.branch?.state),
    );
  });

  protected readonly hasPhone = computed(() => !!this.auth.user()?.phone);

  protected readonly steps: Step[] = ['branch', 'confirm'];
  protected readonly stepNumber = computed(() => this.steps.indexOf(this.step()) + 1);

  protected readonly title = computed(() => {
    if (!this.auth.isLoggedIn()) return t('portal.reserve.guestTitle');
    return this.step() === 'done' ? t('portal.reserve.doneTitle') : t('portal.reserve.title');
  });

  protected readonly subtitle = computed(() =>
    !this.auth.isLoggedIn() || this.step() === 'done'
      ? ''
      : t('portal.reserve.stepOf', {
          step: this.stepNumber(),
          total: this.steps.length,
          name: t(`portal.reserve.steps.${this.step()}`),
        }),
  );

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => this.reset());
    });
    effect(() => {
      const options = this.options();
      untracked(() => {
        if (!options.some((option) => option.id === this.branchId())) {
          this.branchId.set(options[0]?.id ?? null);
        }
      });
    });
  }

  private reset(): void {
    this.step.set('branch');
    this.branchId.set(this.options()[0]?.id ?? null);
    this.privacy.set(false);
    this.busy.set(false);
    this.error.set('');
    this.submitted.set(false);
    this.result.set(null);
    this.limitReached.set(false);
    this.phoneMissing.set(false);
    this.note = '';
  }

  protected close(): void {
    this.closed.emit();
  }

  protected go(step: Step): void {
    this.error.set('');
    this.submitted.set(false);
    this.step.set(step);
  }

  protected chooseBranch(id: number): void {
    this.branchId.set(id);
  }

  protected async confirm(): Promise<void> {
    this.submitted.set(true);
    const option = this.selected();
    if (!option || this.busy() || !this.privacy()) return;
    if (!this.hasPhone()) {
      this.phoneMissing.set(true);
      this.error.set(t('portal.reserve.errors.PHONE_REQUIRED'));
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.limitReached.set(false);
    this.phoneMissing.set(false);
    try {
      const reservation = await this.api.reserve({
        productId: this.product().id,
        branchId: option.id,
        note: this.note.trim() || undefined,
        acceptPrivacy: true,
      });
      this.result.set(reservation);
      this.step.set('done');
    } catch (reason) {
      this.onConfirmError(reason);
    } finally {
      this.busy.set(false);
    }
  }

  private onConfirmError(reason: unknown): void {
    switch (apiErrorCode(reason)) {
      case 'OUT_OF_STOCK':
        this.submitted.set(false);
        this.step.set('branch');
        this.error.set(t('portal.reserve.errors.OUT_OF_STOCK'));
        this.outOfStock.emit();
        return;
      case 'RESERVATION_LIMIT':
        this.limitReached.set(true);
        this.error.set(t('portal.reserve.errors.RESERVATION_LIMIT'));
        return;
      case 'NOT_RESERVABLE':
        this.error.set(t('portal.reserve.errors.NOT_RESERVABLE'));
        return;
      case 'PHONE_REQUIRED':
        this.phoneMissing.set(true);
        this.error.set(t('portal.reserve.errors.PHONE_REQUIRED'));
        return;
      default:
        this.error.set(apiErrorMessage(reason));
    }
  }

  protected reservedDeadline(reservation: PublicReservation): string {
    return deadlineText(reservation.expiresAt, reservation.branch.timezone);
  }
}
