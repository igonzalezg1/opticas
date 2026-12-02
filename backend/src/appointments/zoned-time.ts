const MINUTE = 60_000;

function offsetMinutes(date: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return Math.round((asUtc - date.getTime()) / MINUTE);
}

/** El instante en que son `minutesOfDay` minutos después de la medianoche local de `day`. */
export function zonedInstant(
  day: string,
  minutesOfDay: number,
  timezone: string,
): Date {
  const guess = new Date(`${day}T00:00:00Z`).getTime() + minutesOfDay * MINUTE;
  const first = guess - offsetMinutes(new Date(guess), timezone) * MINUTE;
  return new Date(guess - offsetMinutes(new Date(first), timezone) * MINUTE);
}

export function formatLocalTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatLocalDay(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: timezone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}
