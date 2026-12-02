import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { t } from '../../../core/i18n/i18n';
import { PublicReservation } from '../../../core/models/portal';
import { mediaUrl } from '../../../core/services/api-client';
import { PortalApi } from '../../../core/services/portal-api';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { formatPhone, normalizePhone, pesos, whatsappLink } from '../../../core/utils/mexico';
import {
  branchAddress,
  deadlineText,
  isActiveReservation,
  isValidCode,
  mapsLink,
  stateTimezone,
  timeLeft,
} from '../../../core/utils/portal';
import { ErrorNote } from '../../../shared/components/error-note/error-note';
import { Icon } from '../../../shared/components/icon/icon';
import { Modal } from '../../../shared/components/modal/modal';
import { PhoneSessionStore } from '../../../shared/components/portal-reserve/phone-session';

type Phase = 'phone' | 'code' | 'list';

@Component({
  selector: 'app-portal-my-reservations',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, ErrorNote, Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './my-reservations.html',
})
export class PortalMyReservationsPage {
  private readonly api = inject(PortalApi);
  private readonly sessions = inject(PhoneSessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private timer: ReturnType<typeof setInterval> | undefined;

  protected readonly t = t;
  protected readonly pesos = pesos;
  protected readonly addressLine = branchAddress;
  protected readonly mapsLink = mapsLink;
  protected readonly formatPhone = formatPhone;

  protected readonly phase = signal<Phase>('phone');
  protected readonly phone = signal('');
  protected code = '';
  protected readonly busy = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly simulated = signal(false);
  protected readonly cooldown = signal(0);
  protected readonly submitted = signal(false);
  protected readonly reservations = signal<PublicReservation[]>([]);
  protected readonly cancelling = signal<PublicReservation | null>(null);
  protected readonly now = signal(Date.now());

  protected readonly phoneDigits = computed(() => normalizePhone(this.phone()));
  protected readonly active = computed(() =>
    this.reservations().filter((item) => isActiveReservation(item.status)),
  );
  protected readonly past = computed(() =>
    this.reservations().filter((item) => !isActiveReservation(item.status)),
  );

  constructor() {
    const session = this.sessions.get();
    if (session) {
      this.phone.set(session.phone);
      void this.loadList(session.token);
    }
    const tick = setInterval(() => this.now.set(Date.now()), 30_000);
    this.destroyRef.onDestroy(() => {
      clearInterval(tick);
      clearInterval(this.timer);
    });
  }

  protected image(reservation: PublicReservation): string | null {
    return mediaUrl(reservation.product.images[0]?.url);
  }

  protected deadline(reservation: PublicReservation): string {
    return deadlineText(reservation.expiresAt, stateTimezone(reservation.branch.state));
  }

  protected remaining(reservation: PublicReservation): string {
    const left = timeLeft(reservation.expiresAt, this.now());
    if (left.expired) return t('portal.mine.expiredNow');
    if (left.days > 0) return t('portal.mine.leftDays', { days: left.days, hours: left.hours });
    if (left.hours > 0)
      return t('portal.mine.leftHours', { hours: left.hours, minutes: left.minutes });
    return t('portal.mine.leftMinutes', { minutes: left.minutes });
  }

  protected whatsapp(reservation: PublicReservation): string {
    return whatsappLink(
      reservation.branch.whatsapp ?? '',
      t('portal.mine.whatsappText', { code: reservation.code }),
    );
  }

  protected async requestCode(): Promise<void> {
    this.submitted.set(true);
    const phone = this.phoneDigits();
    if (!phone || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const response = await this.api.requestPhoneCode(phone);
      this.simulated.set(response.simulated);
      this.enterCodeStep();
    } catch (reason) {
      if (apiErrorCode(reason) === 'CODE_COOLDOWN') {
        this.error.set(t('portal.mine.codeCooldown'));
        this.enterCodeStep();
      } else {
        this.error.set(apiErrorMessage(reason));
      }
    } finally {
      this.busy.set(false);
    }
  }

  private enterCodeStep(): void {
    this.code = '';
    this.phase.set('code');
    clearInterval(this.timer);
    this.cooldown.set(60);
    this.timer = setInterval(() => {
      this.cooldown.update((seconds) => Math.max(0, seconds - 1));
      if (this.cooldown() === 0) clearInterval(this.timer);
    }, 1000);
  }

  protected onCodeInput(): void {
    this.code = this.code.replace(/\D/g, '').slice(0, 6);
    if (isValidCode(this.code)) void this.verify();
  }

  protected async verify(): Promise<void> {
    const phone = this.phoneDigits();
    if (!phone || this.busy()) return;
    if (!isValidCode(this.code)) {
      this.error.set(t('portal.mine.codeInvalid'));
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const { phoneToken } = await this.api.verifyPhoneCode(phone, this.code);
      this.sessions.save(phone, phoneToken);
      await this.loadList(phoneToken);
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
      this.code = '';
    } finally {
      this.busy.set(false);
    }
  }

  protected async loadList(token: string): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.reservations.set(await this.api.myReservations(token));
      this.phase.set('list');
    } catch (reason) {
      if (apiErrorCode(reason) === 'PHONE_TOKEN_INVALID') {
        this.leave();
        this.error.set(t('portal.mine.sessionExpired'));
      } else {
        this.phase.set('list');
        this.error.set(apiErrorMessage(reason));
      }
    } finally {
      this.loading.set(false);
    }
  }

  protected reload(): void {
    const session = this.sessions.get();
    if (session) void this.loadList(session.token);
    else this.leave();
  }

  protected leave(): void {
    this.sessions.clear();
    clearInterval(this.timer);
    this.reservations.set([]);
    this.phone.set('');
    this.code = '';
    this.error.set('');
    this.submitted.set(false);
    this.phase.set('phone');
  }

  protected async cancel(): Promise<void> {
    const reservation = this.cancelling();
    const session = this.sessions.get();
    if (!reservation || this.busy()) return;
    if (!session) {
      this.cancelling.set(null);
      this.leave();
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const updated = await this.api.cancelMyReservation(reservation.code, session.phone);
      this.reservations.update((list) =>
        list.map((item) => (item.code === updated.code ? updated : item)),
      );
      this.cancelling.set(null);
    } catch (reason) {
      this.cancelling.set(null);
      if (apiErrorCode(reason) === 'RESERVATION_CLOSED') {
        this.error.set(t('portal.mine.alreadyClosed'));
        this.reload();
      } else {
        this.error.set(apiErrorMessage(reason));
      }
    } finally {
      this.busy.set(false);
    }
  }
}
