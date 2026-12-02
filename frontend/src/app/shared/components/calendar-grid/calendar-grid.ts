import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { tCount } from '../../../core/i18n/i18n';
import {
  dayNumber,
  sameMonth,
  weekdayInitials,
  weekdayDayMonth,
} from '../../../core/utils/calendar';

/** Puntos por día como máximo; más citas se ven igual que tres. */
const MAX_DOTS = 3;

/**
 * Calendario con un punto por cita en cada día.
 *
 *   <app-calendar-grid [weeks]="weeks()" [month]="selected()" [selected]="selected()"
 *     [today]="today()" [counts]="counts()" (picked)="pick($event)" />
 */
@Component({
  selector: 'app-calendar-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="grid grid-cols-7">
      @for (letter of initials(); track $index) {
        <span class="over-label py-1.5 text-center">{{ letter }}</span>
      }
      @for (week of weeks(); track week[0]) {
        @for (date of week; track date) {
          <button
            type="button"
            class="group flex cursor-pointer justify-center py-0.5 disabled:cursor-default"
            [disabled]="isDisabled(date)"
            [attr.aria-pressed]="date === selected()"
            [attr.aria-label]="label(date)"
            (click)="picked.emit(date)"
          >
            <span
              class="flex h-11 w-10 flex-col items-center justify-center gap-[3px] rounded-xl transition-colors duration-150"
              [class]="
                date === selected()
                  ? 'bg-brand text-white'
                  : isDisabled(date)
                    ? ''
                    : 'group-hover:bg-sunken'
              "
            >
              <span class="text-base leading-5 tabular-nums" [class]="numberClass(date)">
                {{ dayNumber(date) }}
              </span>
              <span class="flex h-1 gap-[3px]" [class.opacity-40]="isDim(date)">
                @for (dot of dots(date); track $index) {
                  <span
                    class="size-1 rounded-full"
                    [class]="date === selected() ? 'bg-card' : 'bg-accent'"
                  ></span>
                }
              </span>
            </span>
          </button>
        }
      }
    </div>
  `,
})
export class CalendarGrid {
  /** Semanas de lunes a domingo, p. ej. de `monthWeeks` o una sola de `weekOf`. */
  readonly weeks = input.required<string[][]>();
  /** Mes que se muestra: los días de los meses vecinos van atenuados. `null` para no atenuar. */
  readonly month = input<string | null>(null);
  readonly selected = input.required<string>();
  readonly today = input.required<string>();
  readonly counts = input<Record<string, number>>({});
  /** Los días anteriores no se pueden elegir. */
  readonly minDate = input<string>();
  readonly picked = output<string>();

  protected readonly initials = weekdayInitials;
  protected readonly dayNumber = dayNumber;

  protected isDisabled(date: string): boolean {
    const min = this.minDate();
    return min !== undefined && date < min;
  }

  protected isDim(date: string): boolean {
    const month = this.month();
    return (month !== null && !sameMonth(date, month)) || this.isDisabled(date);
  }

  protected numberClass(date: string): string {
    const active = date === this.selected();
    const today = date === this.today();
    const weight = active || today ? 'font-bold' : 'font-semibold';
    if (active) return weight;
    if (this.isDim(date)) return `${weight} text-subtle opacity-60`;
    return today ? `${weight} text-accent-strong` : weight;
  }

  protected dots(date: string): number[] {
    return Array.from({ length: Math.min(this.counts()[date] ?? 0, MAX_DOTS) }, (_, i) => i);
  }

  protected label(date: string): string {
    const count = this.counts()[date] ?? 0;
    return `${weekdayDayMonth(date)}${count ? `, ${tCount('shared.calendarGrid.appointments', count)}` : ''}`;
  }
}
