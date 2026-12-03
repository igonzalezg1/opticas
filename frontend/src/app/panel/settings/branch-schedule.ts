import { ChangeDetectionStrategy, Component, model, signal } from '@angular/core';
import { t } from '../../core/i18n/i18n';
import { BranchSchedule, TimeRange } from '../../core/models/models';
import { deviceToday } from '../../core/utils/calendar';
import { calendarDate } from '../../core/utils/dates';
import {
  defaultSchedule,
  MAX_RANGES_PER_DAY,
  nextRange,
  scheduleError,
} from '../../core/utils/schedule';
import { Checkbox } from '../../shared/components/checkbox/checkbox';
import { Icon } from '../../shared/components/icon/icon';

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const dayName = (day: number) => t(`settings.schedule.days.${DAY_KEYS[day]}`);

/** El primer problema del horario, ya con el nombre del día; vacío si se puede guardar. */
export function scheduleProblem(schedule: BranchSchedule | null): string {
  const problem = schedule && scheduleError(schedule);
  if (!problem) return '';
  return t(`settings.schedule.errors.${problem.error}`, {
    day: problem.day === null ? '' : dayName(problem.day).toLowerCase(),
  });
}

/**
 * Horario de atención de una sucursal: días de la semana con sus tramos y días cerrados. `null`
 * es sin horario.
 *
 *   <app-branch-schedule [(value)]="schedule" />
 */
@Component({
  selector: 'app-branch-schedule',
  imports: [Checkbox, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './branch-schedule.html',
})
export class BranchScheduleEditor {
  protected readonly t = t;
  protected readonly calendarDate = calendarDate;
  protected readonly dayName = dayName;
  protected readonly dayKeys = DAY_KEYS;
  protected readonly maxRanges = MAX_RANGES_PER_DAY;
  protected readonly today = deviceToday();

  readonly value = model<BranchSchedule | null>(null);

  protected readonly newDate = signal('');
  /** Lo que se tenía marcado al quitar el horario, por si se vuelve a poner. */
  private kept = defaultSchedule();

  protected setEnabled(enabled: boolean): void {
    const current = this.value();
    if (current) this.kept = current;
    this.value.set(enabled ? this.kept : null);
  }

  private change(update: (schedule: BranchSchedule) => BranchSchedule): void {
    const current = this.value();
    if (current) this.value.set(update(current));
  }

  private setDay(day: number, update: (ranges: TimeRange[]) => TimeRange[]): void {
    this.change((schedule) => ({
      ...schedule,
      week: schedule.week.map((ranges, index) => (index === day ? update(ranges) : ranges)),
    }));
  }

  protected toggleDay(day: number): void {
    this.setDay(day, (ranges) => (ranges.length ? [] : [nextRange([])]));
  }

  protected addRange(day: number): void {
    this.setDay(day, (ranges) => [...ranges, nextRange(ranges)]);
  }

  protected removeRange(day: number, position: number): void {
    this.setDay(day, (ranges) => ranges.filter((_, index) => index !== position));
  }

  protected setTime(day: number, position: number, key: keyof TimeRange, value: string): void {
    this.setDay(day, (ranges) =>
      ranges.map((range, index) => (index === position ? { ...range, [key]: value } : range)),
    );
  }

  protected addDate(): void {
    const date = this.newDate();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    this.change((schedule) => ({
      ...schedule,
      closedDates: [...new Set([...schedule.closedDates, date])].sort(),
    }));
    this.newDate.set('');
  }

  protected removeDate(date: string): void {
    this.change((schedule) => ({
      ...schedule,
      closedDates: schedule.closedDates.filter((item) => item !== date),
    }));
  }
}
