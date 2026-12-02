/** `YYYY-MM-DD` de un instante en una zona horaria. */
export function localDate(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** Minutos que hay que sumarle a UTC para obtener la hora local en ese instante. */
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
  return Math.round((asUtc - date.getTime()) / 60_000);
}

/** El instante en que empieza el día `YYYY-MM-DD` en esa zona horaria. */
export function startOfLocalDay(day: string, timezone: string): Date {
  const guess = new Date(`${day}T00:00:00Z`);
  return new Date(guess.getTime() - offsetMinutes(guess, timezone) * 60_000);
}

/** `[inicio, fin)` del rango de días locales `from`…`to` (ambos incluidos), en UTC. */
export function localRange(
  from: string,
  to: string,
  timezone: string,
): { start: Date; end: Date } {
  return {
    start: startOfLocalDay(from, timezone),
    end: startOfLocalDay(addDays(to, 1), timezone),
  };
}

/** Suma días a una fecha `YYYY-MM-DD`. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Suma meses a una fecha `YYYY-MM-DD` (31 ene + 1 mes = 28/29 feb). */
export function addMonths(day: string, months: number): string {
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(dayOfMonth, last));
  return target.toISOString().slice(0, 10);
}
