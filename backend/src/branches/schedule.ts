import { BadRequestException } from '@nestjs/common';

/** Tramo de atención en la hora local de la sucursal, de "09:00" a "14:00". */
export interface TimeRange {
  from: string;
  to: string;
}

/**
 * Horario de atención de una sucursal. `week[0]` es lunes y `week[6]` domingo; un día sin
 * tramos está cerrado.
 */
export interface BranchSchedule {
  week: TimeRange[][];
  /** Días en que no se atiende aunque toque, "2026-12-25". */
  closedDates: string[];
}

export const MAX_RANGES_PER_DAY = 3;
export const MAX_CLOSED_DATES = 120;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const toMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

const invalid = (message: string) => new BadRequestException(message);

function parseDay(raw: unknown): TimeRange[] {
  if (!Array.isArray(raw) || raw.length > MAX_RANGES_PER_DAY) {
    throw invalid(
      `Cada día admite hasta ${MAX_RANGES_PER_DAY} tramos de atención`,
    );
  }
  const ranges = raw.map((item: unknown) => {
    const { from, to } = (item ?? {}) as Partial<TimeRange>;
    if (
      typeof from !== 'string' ||
      typeof to !== 'string' ||
      !TIME.test(from) ||
      !TIME.test(to)
    ) {
      throw invalid('Las horas del horario van como HH:MM');
    }
    if (from >= to) {
      throw invalid('Cada tramo debe cerrar después de abrir');
    }
    return { from, to };
  });
  ranges.sort((a, b) => a.from.localeCompare(b.from));
  if (
    ranges.some(
      (range, index) => index > 0 && range.from < ranges[index - 1].to,
    )
  ) {
    throw invalid('Los tramos de un mismo día no pueden encimarse');
  }
  return ranges;
}

/** Valida el horario que llega del cliente y lo regresa ordenado. */
export function parseSchedule(raw: unknown): BranchSchedule {
  const { week, closedDates = [] } = (raw ?? {}) as Partial<BranchSchedule>;
  if (!Array.isArray(week) || week.length !== 7) {
    throw invalid('El horario lleva los siete días de la semana');
  }
  const days = week.map(parseDay);
  if (!days.some((day) => day.length)) {
    throw invalid('Marca al menos un día de atención');
  }
  if (
    !Array.isArray(closedDates) ||
    closedDates.length > MAX_CLOSED_DATES ||
    closedDates.some((date) => typeof date !== 'string' || !DATE.test(date))
  ) {
    throw invalid('Los días cerrados van como AAAA-MM-DD');
  }
  return { week: days, closedDates: [...new Set(closedDates)].sort() };
}

/** Día ("2026-03-14") y minuto del día de un instante en una zona horaria. */
export function localDayMinutes(
  instant: Date,
  timezone: string,
): { day: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return {
    day: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
}

/** Tramos `[inicio, fin)` en minutos en que se atiende ese día; vacío si está cerrado. */
export function rangesOn(
  schedule: BranchSchedule,
  day: string,
): [number, number][] {
  if (schedule.closedDates.includes(day)) return [];
  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  return schedule.week[weekday].map((range) => [
    toMinutes(range.from),
    toMinutes(range.to),
  ]);
}

/** Por qué una cita no cabe en el horario; `null` si cabe o si la sucursal no tiene horario. */
export function scheduleConflict(
  schedule: BranchSchedule | null,
  startsAt: Date,
  endsAt: Date,
  timezone: string,
): 'closed' | 'outside' | null {
  if (!schedule) return null;
  const { day, minutes } = localDayMinutes(startsAt, timezone);
  const ranges = rangesOn(schedule, day);
  if (!ranges.length) return 'closed';
  const end = minutes + (endsAt.getTime() - startsAt.getTime()) / 60_000;
  return ranges.some(([from, to]) => minutes >= from && end <= to)
    ? null
    : 'outside';
}

const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** El horario en una línea para el público, p. ej. «Lun a vie 09:00–18:00 · Sáb 09:00–14:00». */
export function scheduleSummary(schedule: BranchSchedule): string {
  const hoursOf = (day: TimeRange[]) =>
    day.map((range) => `${range.from}–${range.to}`).join(' y ');
  const groups: { first: number; last: number; hours: string }[] = [];
  schedule.week.forEach((day, index) => {
    if (!day.length) return;
    const hours = hoursOf(day);
    const previous = groups[groups.length - 1];
    if (previous && previous.last === index - 1 && previous.hours === hours) {
      previous.last = index;
    } else {
      groups.push({ first: index, last: index, hours });
    }
  });
  return groups
    .map(({ first, last, hours }) => {
      const days =
        first === last
          ? DAY_NAMES[first]
          : `${DAY_NAMES[first]} a ${DAY_NAMES[last].toLowerCase()}`;
      return `${days} ${hours}`;
    })
    .join(' · ');
}
