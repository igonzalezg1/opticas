import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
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
import { PortalApi } from '../../../core/services/portal-api';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { formatPhone, normalizePhone, pesos } from '../../../core/utils/mexico';
import {
  branchAddress,
  deadlineText,
  isValidCode,
  isValidEmail,
  mapsLink,
  reservationDeadline,
  stateTimezone,
} from '../../../core/utils/portal';
import { ErrorNote } from '../error-note/error-note';
import { Icon } from '../icon/icon';
import { Modal } from '../modal/modal';
import { PortalPrivacyCheck } from '../portal-privacy-check/portal-privacy-check';
import { PhoneSessionStore } from './phone-session';

type Step = 'branch' | 'details' | 'code' | 'confirm' | 'done';

interface BranchOption {
  id: number;
  name: string;
  status: AvailabilityStatus;
  branch: PublicBranch | null;
}

const COOLDOWN_SECONDS = 60;

/** Hoja para apartar un lente sin salir de la página: sucursal, datos, código y confirmación. */
@Component({
  selector: 'app-portal-reserve',
  imports: [FormsModule, RouterLink, ErrorNote, Icon, Modal, PortalPrivacyCheck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './portal-reserve.html',
})
export class PortalReserve {
  private readonly api = inject(PortalApi);
  private readonly sessions = inject(PhoneSessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private timer: ReturnType<typeof setInterval> | undefined;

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
  protected readonly info = signal('');
  protected readonly simulated = signal(false);
  protected readonly cooldown = signal(0);
  protected readonly submitted = signal(false);
  protected readonly result = signal<PublicReservation | null>(null);
  protected readonly limitReached = signal(false);
  protected readonly verifiedPhone = signal<string | null>(null);

  protected name = '';
  protected readonly phone = signal('');
  protected email = '';
  protected note = '';
  protected code = '';

  protected readonly holdHours = computed(() => this.optica()?.reservationHours ?? 48);

  protected readonly options = computed<BranchOption[]>(() =>
    this.product()
      .availability.filter((item) => item.status !== 'out')
      .map((item) => ({
        id: item.branchId,
        name: item.branchName,
        status: item.status,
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

  protected readonly steps = computed<Step[]>(() =>
    this.verifiedPhone() !== null && this.verifiedPhone() === normalizePhone(this.phone())
      ? ['branch', 'details', 'confirm']
      : ['branch', 'details', 'code', 'confirm'],
  );

  protected readonly stepNumber = computed(() => this.steps().indexOf(this.step()) + 1);

  protected readonly title = computed(() =>
    this.step() === 'done' ? t('portal.reserve.doneTitle') : t('portal.reserve.title'),
  );

  protected readonly subtitle = computed(() =>
    this.step() === 'done'
      ? ''
      : t('portal.reserve.stepOf', {
          step: this.stepNumber(),
          total: this.steps().length,
          name: t(`portal.reserve.steps.${this.step()}`),
        }),
  );

  protected readonly phoneDigits = computed(() => normalizePhone(this.phone()));

  protected isEmailOk(): boolean {
    return isValidEmail(this.email.trim());
  }

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => this.reset());
    });
    this.destroyRef.onDestroy(() => clearInterval(this.timer));
  }

  private reset(): void {
    const session = this.sessions.get();
    this.step.set('branch');
    this.branchId.set(this.options()[0]?.id ?? null);
    this.privacy.set(false);
    this.busy.set(false);
    this.error.set('');
    this.info.set('');
    this.submitted.set(false);
    this.result.set(null);
    this.limitReached.set(false);
    this.verifiedPhone.set(session?.phone ?? null);
    this.name = '';
    this.phone.set(session?.phone ?? '');
    this.email = '';
    this.note = '';
    this.code = '';
    this.stopCooldown();
  }

  protected close(): void {
    this.closed.emit();
  }

  protected go(step: Step): void {
    this.error.set('');
    this.info.set('');
    this.submitted.set(false);
    this.step.set(step);
  }

  protected back(): void {
    const steps = this.steps();
    const index = steps.indexOf(this.step());
    if (index > 0) this.go(steps[index - 1]);
  }

  protected chooseBranch(id: number): void {
    this.branchId.set(id);
  }

  protected useAnotherPhone(): void {
    this.sessions.clear();
    this.verifiedPhone.set(null);
    this.phone.set('');
  }

  protected detailsError(): boolean {
    return (
      this.name.trim().length < 2 ||
      !this.phoneDigits() ||
      (this.email.trim() !== '' && !isValidEmail(this.email.trim()))
    );
  }

  protected async nextFromDetails(): Promise<void> {
    this.submitted.set(true);
    if (this.detailsError()) return;
    this.submitted.set(false);
    if (this.steps().includes('code')) {
      await this.requestCode();
    } else {
      this.go('confirm');
    }
  }

  protected async requestCode(): Promise<void> {
    const phone = this.phoneDigits();
    if (!phone || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.info.set('');
    try {
      const response = await this.api.requestPhoneCode(phone);
      this.simulated.set(response.simulated);
      this.code = '';
      this.startCooldown();
      this.step.set('code');
    } catch (reason) {
      if (apiErrorCode(reason) === 'CODE_COOLDOWN') {
        this.startCooldown();
        this.info.set(t('portal.reserve.codeCooldown'));
        this.step.set('code');
      } else {
        this.error.set(apiErrorMessage(reason));
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected onCodeInput(): void {
    this.code = this.code.replace(/\D/g, '').slice(0, 6);
    if (isValidCode(this.code)) void this.verifyCode();
  }

  protected async verifyCode(): Promise<void> {
    const phone = this.phoneDigits();
    if (!phone || this.busy()) return;
    if (!isValidCode(this.code)) {
      this.error.set(t('portal.reserve.codeInvalid'));
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const { phoneToken } = await this.api.verifyPhoneCode(phone, this.code);
      this.sessions.save(phone, phoneToken);
      this.verifiedPhone.set(phone);
      this.stopCooldown();
      this.go('confirm');
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
      this.code = '';
    } finally {
      this.busy.set(false);
    }
  }

  protected async confirm(): Promise<void> {
    this.submitted.set(true);
    const option = this.selected();
    const session = this.sessions.get();
    if (!option || this.busy()) return;
    if (!this.privacy()) return;
    if (!session || session.phone !== this.phoneDigits()) {
      this.verifiedPhone.set(null);
      this.info.set(t('portal.reserve.errors.PHONE_TOKEN_INVALID'));
      await this.requestCode();
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.limitReached.set(false);
    try {
      const reservation = await this.api.reserve({
        phoneToken: session.token,
        productId: this.product().id,
        branchId: option.id,
        name: this.name.trim(),
        email: this.email.trim() || undefined,
        note: this.note.trim() || undefined,
        acceptPrivacy: true,
      });
      this.result.set(reservation);
      this.step.set('done');
    } catch (reason) {
      await this.onConfirmError(reason);
    } finally {
      this.busy.set(false);
    }
  }

  private async onConfirmError(reason: unknown): Promise<void> {
    const code = apiErrorCode(reason);
    switch (code) {
      case 'PHONE_TOKEN_INVALID':
        this.sessions.clear();
        this.verifiedPhone.set(null);
        this.submitted.set(false);
        this.info.set(t('portal.reserve.errors.PHONE_TOKEN_INVALID'));
        this.busy.set(false);
        await this.requestCode();
        return;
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
      default:
        this.error.set(apiErrorMessage(reason));
    }
  }

  private startCooldown(): void {
    this.stopCooldown();
    this.cooldown.set(COOLDOWN_SECONDS);
    this.timer = setInterval(() => {
      this.cooldown.update((seconds) => Math.max(0, seconds - 1));
      if (this.cooldown() === 0) clearInterval(this.timer);
    }, 1000);
  }

  private stopCooldown(): void {
    clearInterval(this.timer);
    this.cooldown.set(0);
  }

  protected reservedDeadline(reservation: PublicReservation): string {
    return deadlineText(reservation.expiresAt, stateTimezone(reservation.branch.state));
  }
}
