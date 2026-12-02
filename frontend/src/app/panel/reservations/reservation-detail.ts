import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  viewChild,
  ElementRef,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { t } from '../../core/i18n/i18n';
import { StaffReservationDetail } from '../../core/models/portal';
import { Api } from '../../core/services/api';
import { mediaUrl } from '../../core/services/api-client';
import { Auth } from '../../core/services/auth';
import { PortalApi } from '../../core/services/portal-api';
import { Toasts } from '../../core/services/toast';
import { sessionWhen } from '../../core/utils/dates';
import { apiErrorCode, apiErrorMessage, apiErrorStatus } from '../../core/utils/format';
import { formatPhone, pesos } from '../../core/utils/mexico';
import { isActiveReservation, timeLeft } from '../../core/utils/portal';
import { isChatClosed, localDay } from '../../core/utils/reservation-chat';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { ReservationChat } from '../../shared/components/reservation-chat/reservation-chat';

type Dialog = 'reject' | 'extend' | null;

@Component({
  selector: 'app-reservation-detail',
  imports: [FormsModule, RouterLink, ErrorNote, Icon, Modal, ReservationChat],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reservation-detail.html',
})
export class ReservationDetailPage {
  private readonly portal = inject(PortalApi);
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly pesos = pesos;
  protected readonly formatPhone = formatPhone;
  protected readonly presets = [24, 48, 72];

  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => Number(params.get('id')))),
    { initialValue: 0 },
  );

  protected readonly canWrite = computed(() =>
    ['owner', 'seller'].includes(this.auth.user()?.role ?? ''),
  );
  protected readonly reservation = signal<StaffReservationDetail | null>(null);
  protected readonly timezone = signal('America/Mexico_City');
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly dialog = signal<Dialog>(null);
  protected readonly dialogError = signal('');
  protected reason = '';
  protected hours = '48';
  protected readonly submitted = signal(false);

  protected readonly active = computed(() => {
    const reservation = this.reservation();
    return !!reservation && isActiveReservation(reservation.status);
  });
  private readonly chatSection = viewChild<ElementRef<HTMLElement>>('chatSection');
  protected readonly chatClosed = computed(() => {
    const reservation = this.reservation();
    return !!reservation && isChatClosed(reservation, Date.now());
  });
  protected readonly agendaDay = computed(() => {
    const appointment = this.reservation()?.appointment;
    return appointment ? localDay(appointment.startsAt, this.timezone()) : '';
  });
  protected readonly cover = computed(() => mediaUrl(this.reservation()?.product.images[0]?.url));
  protected readonly left = computed(() => {
    const reservation = this.reservation();
    if (!reservation || !this.active()) return '';
    const left = timeLeft(reservation.expiresAt, Date.now());
    if (left.expired) return t('reservations.left.expired');
    if (left.days > 0) return t('reservations.left.days', { days: left.days, hours: left.hours });
    if (left.hours > 0)
      return t('reservations.left.hours', { hours: left.hours, minutes: left.minutes });
    return t('reservations.left.minutes', { minutes: left.minutes });
  });

  constructor() {
    effect(() => void this.load(this.id()));
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set('');
    try {
      const [reservation, branches] = await Promise.all([
        this.portal.reservation(id),
        this.api.branches().catch(() => []),
      ]);
      this.reservation.set(reservation);
      this.timezone.set(
        branches.find((branch) => branch.id === reservation.branch.id)?.timezone ??
          'America/Mexico_City',
      );
    } catch (reason) {
      this.reservation.set(null);
      if (apiErrorStatus(reason) === 404) this.notFound.set(true);
      else this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected when(iso: string | null): string {
    return iso ? sessionWhen(iso, this.timezone()) : '';
  }

  protected async confirm(): Promise<void> {
    await this.act(() => this.portal.confirmReservation(this.id()), 'reservations.confirmed');
  }

  protected openDialog(dialog: Dialog): void {
    this.dialogError.set('');
    this.submitted.set(false);
    this.reason = '';
    this.hours = '48';
    this.dialog.set(dialog);
  }

  protected reasonOk(): boolean {
    const length = this.reason.trim().length;
    return length >= 3 && length <= 200;
  }

  protected hoursValue(): number | null {
    const value = Number(this.hours);
    return Number.isInteger(value) && value >= 1 && value <= 720 ? value : null;
  }

  protected async reject(): Promise<void> {
    this.submitted.set(true);
    if (!this.reasonOk()) return;
    await this.act(
      () => this.portal.rejectReservation(this.id(), this.reason.trim()),
      'reservations.rejected',
    );
  }

  protected async extend(): Promise<void> {
    this.submitted.set(true);
    const hours = this.hoursValue();
    if (hours === null) return;
    await this.act(() => this.portal.extendReservation(this.id(), hours), 'reservations.extended');
  }

  private async act(action: () => Promise<unknown>, doneKey: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.dialogError.set('');
    try {
      await action();
      this.dialog.set(null);
      this.toasts.success(t(doneKey));
      this.reservation.set(await this.portal.reservation(this.id()));
    } catch (reason) {
      const message =
        apiErrorCode(reason) === 'RESERVATION_CLOSED'
          ? t('reservations.closedError')
          : apiErrorMessage(reason);
      if (this.dialog()) this.dialogError.set(message);
      else this.error.set(message);
      if (apiErrorCode(reason) === 'RESERVATION_CLOSED') {
        this.dialog.set(null);
        void this.load(this.id());
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected goToChat(): void {
    this.chatSection()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected convert(): void {
    void this.router.navigate(['/panel/sales/new'], { queryParams: { reservationId: this.id() } });
  }
}
