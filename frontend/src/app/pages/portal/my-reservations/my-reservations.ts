import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { t, tCount } from '../../../core/i18n/i18n';
import { PickupAppointment, PublicReservation } from '../../../core/models/portal';
import { ChatMessageEvent } from '../../../core/models/realtime';
import { mediaUrl } from '../../../core/services/api-client';
import { liveRefresh } from '../../../core/services/live-refresh';
import { Realtime } from '../../../core/services/realtime';
import { PortalApi } from '../../../core/services/portal-api';
import { Toasts } from '../../../core/services/toast';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { pesos, whatsappLink } from '../../../core/utils/mexico';
import {
  branchAddress,
  deadlineText,
  isActiveReservation,
  mapsLink,
  timeLeft,
} from '../../../core/utils/portal';
import { ErrorNote } from '../../../shared/components/error-note/error-note';
import { Icon } from '../../../shared/components/icon/icon';
import { Modal } from '../../../shared/components/modal/modal';
import { PortalChat } from '../../../shared/components/portal-chat/portal-chat';
import { PortalPickup } from '../../../shared/components/portal-pickup/portal-pickup';

@Component({
  selector: 'app-portal-my-reservations',
  imports: [NgTemplateOutlet, RouterLink, ErrorNote, Icon, Modal, PortalChat, PortalPickup],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './my-reservations.html',
})
export class PortalMyReservationsPage {
  private readonly api = inject(PortalApi);
  private readonly realtime = inject(Realtime);
  private readonly toasts = inject(Toasts);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly pesos = pesos;
  protected readonly addressLine = branchAddress;
  protected readonly mapsLink = mapsLink;

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly reservations = signal<PublicReservation[]>([]);
  protected readonly cancelling = signal<PublicReservation | null>(null);
  protected readonly chatCode = signal<string | null>(null);
  protected readonly pickupCode = signal<string | null>(null);
  protected readonly cancellingPickup = signal<string | null>(null);
  protected readonly now = signal(Date.now());

  protected readonly active = computed(() =>
    this.reservations().filter((item) => isActiveReservation(item.status)),
  );
  protected readonly past = computed(() =>
    this.reservations().filter((item) => !isActiveReservation(item.status)),
  );
  protected readonly chatReservation = computed(
    () => this.reservations().find((item) => item.code === this.chatCode()) ?? null,
  );
  protected readonly pickupReservation = computed(
    () => this.reservations().find((item) => item.code === this.pickupCode()) ?? null,
  );

  constructor() {
    void this.load().then(() => this.openFromQuery());
    const tick = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => {
      if (!this.loading()) void this.openFromQuery();
    });
    liveRefresh('portal', ['reservation.updated'], () => this.refresh());
    this.realtime
      .on('portal', 'chat.message')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => this.onChatMessage(event));
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.setList(await this.api.myReservations());
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  private async refresh(): Promise<void> {
    try {
      this.setList(await this.api.myReservations());
    } catch {
      // La lista que ya se ve sigue sirviendo; la próxima consulta lo reintenta.
    }
  }

  private setList(list: PublicReservation[]): void {
    this.reservations.set(list);
  }

  private onChatMessage(event: ChatMessageEvent): void {
    const known = this.reservations().some((item) => item.code === event.code);
    if (!known) {
      void this.refresh();
      return;
    }
    const fromOptica = event.message.sender === 'optica';
    this.reservations.update((list) =>
      list.map((item) =>
        item.code === event.code
          ? {
              ...item,
              lastMessage: {
                sender: event.message.sender,
                body: event.message.body.slice(0, 120),
                createdAt: event.message.createdAt,
              },
              unreadMessages:
                fromOptica && this.chatCode() !== event.code
                  ? item.unreadMessages + 1
                  : item.unreadMessages,
            }
          : item,
      ),
    );
  }

  private async openFromQuery(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const chat = params.get('chat');
    const schedule = params.get('agendar');
    const known = (code: string | null) =>
      code !== null && this.reservations().some((item) => item.code === code);
    if ((chat || schedule) && !known(chat) && !known(schedule)) await this.refresh();
    if (known(chat)) this.chatCode.set(chat);
    else if (known(schedule)) this.pickupCode.set(schedule);
    if (chat || schedule) {
      void this.router.navigate([], {
        queryParams: { chat: null, agendar: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  protected image(reservation: PublicReservation): string | null {
    return mediaUrl(reservation.product.images[0]?.url);
  }

  protected deadline(reservation: PublicReservation): string {
    return deadlineText(reservation.expiresAt, reservation.branch.timezone);
  }

  protected appointmentText(
    appointment: PickupAppointment,
    reservation: PublicReservation,
  ): string {
    return deadlineText(appointment.startsAt, reservation.branch.timezone);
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

  protected lastMessage(reservation: PublicReservation): string {
    const last = reservation.lastMessage;
    if (!last) return '';
    return last.sender === 'customer'
      ? t('portal.mine.lastMessageYou', { body: last.body })
      : last.body;
  }

  private patch(code: string, changes: Partial<PublicReservation>): void {
    this.reservations.update((list) =>
      list.map((item) => (item.code === code ? { ...item, ...changes } : item)),
    );
  }

  protected onChatRead(): void {
    const code = this.chatCode();
    if (code) this.patch(code, { unreadMessages: 0 });
  }

  protected onChatSent(message: { body: string; createdAt: string }): void {
    const code = this.chatCode();
    if (code) {
      this.patch(code, {
        lastMessage: {
          sender: 'customer',
          body: message.body.slice(0, 120),
          createdAt: message.createdAt,
        },
      });
    }
  }

  protected onScheduled(appointment: PickupAppointment): void {
    const code = this.pickupCode();
    if (!code) return;
    this.patch(code, { appointment });
    this.pickupCode.set(null);
    this.toasts.success(t('portal.mine.appointment.scheduled'));
  }

  protected onPickupReservationClosed(): void {
    this.pickupCode.set(null);
    void this.refresh();
  }

  protected async cancelPickup(reservation: PublicReservation): Promise<void> {
    if (this.cancellingPickup()) return;
    this.cancellingPickup.set(reservation.code);
    try {
      await this.api.cancelPickup(reservation.code);
      this.patch(reservation.code, { appointment: null });
      this.toasts.info(t('portal.mine.appointment.cancelled'));
    } catch (reason) {
      if (apiErrorCode(reason) === 'RESERVATION_CLOSED') void this.refresh();
      this.toasts.error(apiErrorMessage(reason));
    } finally {
      this.cancellingPickup.set(null);
    }
  }

  protected async cancel(): Promise<void> {
    const reservation = this.cancelling();
    if (!reservation || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const updated = await this.api.cancelMyReservation(reservation.code);
      this.patch(updated.code, updated);
      this.cancelling.set(null);
    } catch (reason) {
      this.cancelling.set(null);
      if (apiErrorCode(reason) === 'RESERVATION_CLOSED') {
        this.error.set(t('portal.mine.alreadyClosed'));
        void this.load();
      } else {
        this.error.set(apiErrorMessage(reason));
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected reload(): void {
    void this.load();
  }
}
