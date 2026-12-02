import { t } from '../i18n/i18n';
import { Appointment, AppointmentStatus, Day } from '../models/clinic';
import { UserRole } from '../models/models';
import { addDays, addMonths } from './calendar';

const DAY_MS = 24 * 60 * 60_000;

/** Día "AAAA-MM-DD" en que cae un instante, en la zona horaria dada. */
export function dayIn(instant: Date | string, timeZone: string): Day {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export const todayIn = (timeZone: string): Day => dayIn(new Date(), timeZone);

export function daysBetween(from: Day, to: Day): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** Revisión por omisión: doce meses después del examen. */
export const defaultNextExam = (examDay: Day): Day => addMonths(examDay, 12);

export const canEditExams = (role: UserRole | undefined): boolean =>
  role === 'owner' || role === 'optometrist';

/** Quién puede atender citas de examen: optometristas y dueño. */
export const isOptometrist = (member: { role: UserRole }): boolean =>
  member.role === 'owner' || member.role === 'optometrist';

export interface DueState {
  kind: 'overdue' | 'today' | 'upcoming';
  days: number;
}

export function dueState(dueOn: Day, today: Day): DueState {
  const days = daysBetween(today, dueOn);
  return { kind: days < 0 ? 'overdue' : days === 0 ? 'today' : 'upcoming', days: Math.abs(days) };
}

/** "Vence hoy", "Venció hace 3 días", "En 2 días". */
export function dueLabel(dueOn: Day, today: Day): string {
  const { kind, days } = dueState(dueOn, today);
  if (kind === 'today') return t('crm.due.today');
  if (kind === 'overdue') {
    return days === 1 ? t('crm.due.yesterday') : t('crm.due.overdue', { days });
  }
  return days === 1 ? t('crm.due.tomorrow') : t('crm.due.upcoming', { days });
}

export function appointmentName(appointment: {
  patient?: { fullName: string } | null;
  customerName?: string | null;
}): string {
  return appointment.patient?.fullName ?? appointment.customerName ?? t('agenda.noName');
}

/** Cita que todavía puede cambiar de hora o estado. */
export const isOpenAppointment = (status: AppointmentStatus): boolean =>
  status === 'scheduled' || status === 'confirmed';

export const isFinalAppointment = (status: AppointmentStatus): boolean =>
  status === 'done' || status === 'cancelled';

/** Estados a los que se puede pasar desde el actual, el más natural primero. */
export function nextStatuses(status: AppointmentStatus): AppointmentStatus[] {
  switch (status) {
    case 'scheduled':
      return ['confirmed', 'arrived', 'no_show', 'cancelled'];
    case 'confirmed':
      return ['arrived', 'no_show', 'cancelled'];
    case 'arrived':
      return ['done', 'no_show', 'cancelled'];
    case 'no_show':
      return ['arrived'];
    default:
      return [];
  }
}

export const statusBadge = (status: AppointmentStatus): string =>
  ({
    scheduled: 'badge-neutral',
    confirmed: 'badge-info',
    arrived: 'badge-warning',
    done: 'badge-success',
    cancelled: 'badge-neutral',
    no_show: 'badge-danger',
  })[status];

/** Agrupa citas por el día local en que empiezan, ya ordenadas por hora. */
export function groupByDay(items: Appointment[], timeZone: string): Record<Day, Appointment[]> {
  const days: Record<Day, Appointment[]> = {};
  for (const item of items) (days[dayIn(item.startsAt, timeZone)] ??= []).push(item);
  for (const list of Object.values(days)) list.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return days;
}

export function countsByDay(items: Appointment[], timeZone: string): Record<Day, number> {
  const counts: Record<Day, number> = {};
  for (const item of items) {
    if (item.status === 'cancelled') continue;
    const day = dayIn(item.startsAt, timeZone);
    counts[day] = (counts[day] ?? 0) + 1;
  }
  return counts;
}

export const weekRange = (day: Day): { from: Day; to: Day } => {
  const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  return { from: monday, to: addDays(monday, 6) };
};

/** Quita espacios y deja `undefined` si queda vacío, para no mandar textos vacíos al API. */
export function trimmed(text: string | null | undefined): string | undefined {
  const value = (text ?? '').trim();
  return value === '' ? undefined : value;
}
