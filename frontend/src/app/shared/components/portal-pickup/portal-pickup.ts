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
import { t } from '../../../core/i18n/i18n';
import { PickupAppointment, PickupSlot, PublicReservation } from '../../../core/models/portal';
import { PortalApi } from '../../../core/services/portal-api';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { deadlineText, pickupDayLabel, pickupDays } from '../../../core/utils/portal';
import { ErrorNote } from '../error-note/error-note';
import { Modal } from '../modal/modal';

/** Elegir día y hora para pasar por lo apartado; al tocar un horario se crea o reagenda la cita. */
@Component({
  selector: 'app-portal-pickup',
  imports: [ErrorNote, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './portal-pickup.html',
})
export class PortalPickup {
  private readonly api = inject(PortalApi);
  protected readonly t = t;
  protected readonly dayLabel = pickupDayLabel;

  readonly open = input.required<boolean>();
  readonly reservation = input.required<PublicReservation>();
  readonly closed = output<void>();
  readonly scheduled = output<PickupAppointment>();
  readonly reservationClosed = output<void>();

  protected readonly day = signal('');
  protected readonly slots = signal<PickupSlot[]>([]);
  protected readonly closedDay = signal(false);
  protected readonly loading = signal(false);
  protected readonly booking = signal<string | null>(null);
  protected readonly error = signal('');

  protected readonly days = computed(() => {
    const reservation = this.reservation();
    return pickupDays(Date.now(), reservation.expiresAt, reservation.branch.timezone);
  });
  protected readonly limit = computed(() =>
    deadlineText(this.reservation().expiresAt, this.reservation().branch.timezone),
  );
  protected readonly changing = computed(() => this.reservation().appointment !== null);

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const days = untracked(() => this.days());
      untracked(() => {
        this.error.set('');
        this.slots.set([]);
        this.booking.set(null);
        void this.choose(days[0] ?? '');
      });
    });
  }

  protected async choose(date: string): Promise<void> {
    this.day.set(date);
    this.slots.set([]);
    if (!date) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const response = await this.api.pickupAvailability(this.reservation().code, date);
      if (this.day() === date) {
        this.slots.set(response.slots);
        this.closedDay.set(response.closed);
      }
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected async book(slot: PickupSlot): Promise<void> {
    if (this.booking()) return;
    this.booking.set(slot.startsAt);
    this.error.set('');
    try {
      const appointment = await this.api.schedulePickup(this.reservation().code, slot.startsAt);
      this.scheduled.emit(appointment);
    } catch (reason) {
      const code = apiErrorCode(reason);
      const known = [
        'SLOT_TAKEN',
        'AFTER_EXPIRATION',
        'PAST_DATE',
        'INVALID_SLOT',
        'RESERVATION_CLOSED',
      ];
      this.error.set(
        code && known.includes(code) ? t(`portal.pickup.errors.${code}`) : apiErrorMessage(reason),
      );
      if (code === 'RESERVATION_CLOSED') this.reservationClosed.emit();
      else await this.choose(this.day());
    } finally {
      this.booking.set(null);
    }
  }
}
