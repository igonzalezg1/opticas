import { t } from '../i18n/i18n';

/**
 * Días del calendario de la óptica como texto "2026-03-14". Se calculan en UTC para que la zona
 * del teléfono no mueva el día; la hora real la pone el API con la zona de la óptica.
 */

const DAY = 24 * 60 * 60_000;

const MONTH_KEYS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];
const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const monthName = (index: number) => t(`core.calendar.months.${MONTH_KEYS[index]}`);
const monthShort = (index: number) => monthName(index).slice(0, 3);
const weekdayName = (index: number) => t(`core.calendar.weekdays.${WEEKDAY_KEYS[index]}`);

/** Iniciales de la semana para el encabezado del calendario, de lunes a domingo. */
export const weekdayInitials = () => WEEKDAY_KEYS.map((key) => t(`core.calendar.initials.${key}`));

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromTime = (time: number) => new Date(time).toISOString().slice(0, 10);
const parts = (date: string) => date.split('-').map(Number) as [number, number, number];

export function addDays(date: string, days: number): string {
  return fromTime(toTime(date) + days * DAY);
}

/** Mismo día del mes de al lado; si no existe (31 de abril), el último de ese mes. */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = parts(date);
  const first = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, last));
  return fromTime(first.getTime());
}

/** 0 = lunes … 6 = domingo. */
export function weekdayIndex(date: string): number {
  return (new Date(toTime(date)).getUTCDay() + 6) % 7;
}

/** Los 7 días (lunes a domingo) de la semana de `date`. */
export function weekOf(date: string): string[] {
  const monday = addDays(date, -weekdayIndex(date));
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

/** Semanas completas que cubren el mes de `date`, con días de los meses vecinos en las orillas. */
export function monthWeeks(date: string): string[][] {
  const [year, month] = parts(date);
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const weeks: string[][] = [];
  let start = weekOf(first)[0];
  do {
    weeks.push(weekOf(start));
    start = addDays(start, 7);
  } while (sameMonth(start, first));
  return weeks;
}

export function sameMonth(a: string, b: string): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

export function dayNumber(date: string): number {
  return parts(date)[2];
}

/** "Marzo 2026". */
export function monthTitle(date: string): string {
  const [year, month] = parts(date);
  return t('core.calendar.monthTitle', { month: monthName(month - 1), year });
}

/** "Sáb · 14". */
export function weekdayDay(date: string): string {
  return t('core.calendar.weekdayDay', {
    weekday: weekdayName(weekdayIndex(date)),
    day: dayNumber(date),
  });
}

/** "Sáb · 14 Mar". */
export function weekdayDayMonth(date: string): string {
  return t('core.calendar.weekdayDayMonth', {
    weekday: weekdayName(weekdayIndex(date)),
    day: dayNumber(date),
    month: monthShort(parts(date)[1] - 1),
  });
}

/** Hoy según el teléfono; sirve hasta que el API diga cuál es hoy en la óptica. */
export function deviceToday(): string {
  const now = new Date();
  return fromTime(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/** "10:30" → 630. */
export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** 630 → "10:30". */
export function fromMinutes(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(
    2,
    '0',
  )}`;
}

export interface Slot {
  time: string;
  /** Se encima con otra cita. */
  busy: boolean;
  /** Ya pasó o no cabe antes del cierre. */
  unavailable: boolean;
}

/**
 * Horarios para empezar una cita de `duration` minutos, cada `step` minutos entre `open` y
 * `close`. Una hora está ocupada si la cita se encimaría con alguna de `taken` ([inicio, fin)
 * en minutos del día).
 */
export function daySlots(options: {
  open: number;
  close: number;
  step: number;
  duration: number;
  taken: [number, number][];
  /** Minuto actual si el día es hoy; las horas anteriores no se pueden elegir. */
  now?: number;
}): Slot[] {
  const { open, close, step, duration, taken, now } = options;
  const slots: Slot[] = [];
  for (let start = open; start < close; start += step) {
    const end = start + duration;
    slots.push({
      time: fromMinutes(start),
      busy: taken.some(([from, to]) => start < to && end > from),
      unavailable: end > close || (now !== undefined && start <= now),
    });
  }
  return slots;
}
