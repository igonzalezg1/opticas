import { locale, t } from '../i18n/i18n';

/**
 * Fechas y horas como las ve la óptica: se formatean en su zona horaria (la manda el API), no en
 * la del teléfono. Si el motor no conoce la zona, se usa la del teléfono.
 */

function format(date: Date, timeZone: string, options: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat(locale(), { ...options, timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale(), options).format(date);
  }
}

/** "10:30" en formato de 24 horas. */
export function clockTime(iso: string, timeZone: string): string {
  return format(new Date(iso), timeZone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

/** "jueves 12 nov" → "JUEVES · 12 NOV". */
export function dayOverline(date: Date, timeZone: string): string {
  const weekday = format(date, timeZone, { weekday: 'long' });
  const day = format(date, timeZone, { day: 'numeric', month: 'short' }).replace('.', '');
  return `${weekday} · ${day}`.toUpperCase();
}

/** Saludo según la hora en la óptica. */
export function greeting(date: Date, timeZone: string): string {
  const hour = Number(format(date, timeZone, { hour: 'numeric', hourCycle: 'h23' }));
  if (hour < 12) return t('core.dates.greeting.morning');
  if (hour < 19) return t('core.dates.greeting.afternoon');
  return t('core.dates.greeting.evening');
}

export function minutesBetween(fromIso: string, toIso: string): number {
  return Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60_000);
}

/** Cuánto falta para que empiece: "En 12 min", "En 1 h 20 min", "Ahora". */
export function startsIn(iso: string, now: number): string {
  const minutes = Math.round((new Date(iso).getTime() - now) / 60_000);
  if (minutes <= 0) return t('core.dates.now');
  if (minutes < 60) return t('core.dates.inMinutes', { minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest
    ? t('core.dates.inHoursMinutes', { hours, minutes: rest })
    : t('core.dates.inHours', { hours });
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "14 MAR", para listas y la línea de tiempo. */
export function shortDay(iso: string, timeZone: string): string {
  return format(new Date(iso), timeZone, { day: 'numeric', month: 'short' })
    .replace('.', '')
    .toUpperCase();
}

/** "Lun 16 / Mar · 11:00", para la próxima sesión. */
export function sessionWhen(iso: string, timeZone: string): string {
  const date = new Date(iso);
  const weekday = capitalize(format(date, timeZone, { weekday: 'short' }).replace('.', ''));
  const day = format(date, timeZone, { day: 'numeric' });
  const month = capitalize(format(date, timeZone, { month: 'short' }).replace('.', ''));
  return t('core.dates.sessionWhen', { weekday, day, month, time: clockTime(iso, timeZone) });
}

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

/** Fecha sin hora ("1993-08-22") → "22 / Ago / 1993". No pasa por zonas horarias. */
export function calendarDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return t('core.dates.calendarDate', {
    day,
    month: t(`core.dates.months.${MONTH_KEYS[month - 1]}`),
    year,
  });
}

/** "08/03" para la fecha de un documento. */
export function dayMonth(iso: string, timeZone: string): string {
  return format(new Date(iso), timeZone, { day: '2-digit', month: '2-digit' });
}

/** Años cumplidos a partir de "1993-08-22". */
export function ageFrom(birthDate: string, now = new Date()): number {
  const [year, month, day] = birthDate.split('-').map(Number);
  const birthdayPassed =
    now.getMonth() + 1 > month || (now.getMonth() + 1 === month && now.getDate() >= day);
  return now.getFullYear() - year - (birthdayPassed ? 0 : 1);
}

/** "26 de noviembre de 2026" para fechas de cobro. */
export function longDate(iso: string, timeZone: string): string {
  return format(new Date(iso), timeZone, { day: 'numeric', month: 'long', year: 'numeric' });
}
