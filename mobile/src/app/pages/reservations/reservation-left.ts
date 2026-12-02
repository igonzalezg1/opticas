import { t } from '../../core/i18n/i18n';
import { ReservationStatus } from '../../core/models/portal';
import { isActiveReservation, timeLeft } from '../../core/utils/portal';

const URGENT_MINUTES = 12 * 60;

/** Cuánto falta para que venza un apartado activo; vacío si ya está cerrado. */
export function reservationLeft(status: ReservationStatus, expiresAt: string, now: number): string {
  if (!isActiveReservation(status)) return '';
  const left = timeLeft(expiresAt, now);
  if (left.expired) return t('reservations.left.expired');
  if (left.days > 0) return t('reservations.left.days', { days: left.days, hours: left.hours });
  if (left.hours > 0) {
    return t('reservations.left.hours', { hours: left.hours, minutes: left.minutes });
  }
  return t('reservations.left.minutes', { minutes: left.minutes });
}

export function isUrgent(status: ReservationStatus, expiresAt: string, now: number): boolean {
  return isActiveReservation(status) && timeLeft(expiresAt, now).totalMinutes < URGENT_MINUTES;
}
