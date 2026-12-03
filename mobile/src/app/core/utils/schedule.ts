import { BranchSchedule, TimeRange } from '../models/models';

export const MAX_RANGES_PER_DAY = 3;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const timeOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Horario con el que arranca el editor: lunes a viernes de 9:00 a 18:00. */
export function defaultSchedule(): BranchSchedule {
  return {
    week: Array.from({ length: 7 }, (_, day) => (day < 5 ? [{ from: '09:00', to: '18:00' }] : [])),
    closedDates: [],
  };
}

/** Copia para editar sin tocar el horario que vino del API. */
export function copySchedule(schedule: BranchSchedule): BranchSchedule {
  return {
    week: schedule.week.map((day) => day.map((range) => ({ ...range }))),
    closedDates: [...schedule.closedDates],
  };
}

/** Tramo que se propone al agregar otro: dos horas después del último cierre, o de 9:00 a 18:00. */
export function nextRange(day: TimeRange[]): TimeRange {
  const last = day[day.length - 1];
  if (!last || !TIME.test(last.to)) return { from: '09:00', to: '18:00' };
  const from = Math.min(minutesOf(last.to) + 120, 22 * 60);
  return { from: timeOf(from), to: timeOf(Math.min(from + 180, 23 * 60 + 59)) };
}

/** Tramos `[apertura, cierre)` en minutos en que se atiende ese día; vacío si está cerrado. */
export function rangesOn(schedule: BranchSchedule, date: string): [number, number][] {
  if (schedule.closedDates.includes(date)) return [];
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  return schedule.week[weekday].map((range) => [minutesOf(range.from), minutesOf(range.to)]);
}

export type ScheduleError = 'time' | 'order' | 'overlap' | 'empty';

/** Primer problema del horario y el día (0 = lunes) donde está; `null` si se puede guardar. */
export function scheduleError(
  schedule: BranchSchedule,
): { error: ScheduleError; day: number | null } | null {
  for (const [day, ranges] of schedule.week.entries()) {
    if (ranges.some((range) => !TIME.test(range.from) || !TIME.test(range.to))) {
      return { error: 'time', day };
    }
    if (ranges.some((range) => range.from >= range.to)) return { error: 'order', day };
    const sorted = [...ranges].sort((a, b) => a.from.localeCompare(b.from));
    if (sorted.some((range, index) => index > 0 && range.from < sorted[index - 1].to)) {
      return { error: 'overlap', day };
    }
  }
  return schedule.week.some((ranges) => ranges.length) ? null : { error: 'empty', day: null };
}

/** "0930" → "09:30" mientras se escribe la hora. */
export function typedTime(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}
