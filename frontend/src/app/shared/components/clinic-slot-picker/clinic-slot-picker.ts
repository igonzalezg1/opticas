import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../../core/i18n/i18n';
import { Day } from '../../../core/models/clinic';
import { ClinicApi } from '../../../core/services/clinic-api';
import { deviceToday } from '../../../core/utils/calendar';
import { apiErrorMessage } from '../../../core/utils/format';
import { ErrorNote } from '../error-note/error-note';

interface Slot {
  startsAt: string;
  time: string;
}

/**
 * Fecha y horarios libres de una sucursal (y de un optometrista, si se indica).
 *
 *   <clinic-slot-picker [branchId]="branchId()" [optometristId]="optometristId()"
 *     [durationMinutes]="duration()" [(date)]="date" [(startsAt)]="startsAt" />
 */
@Component({
  selector: 'clinic-slot-picker',
  imports: [FormsModule, ErrorNote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <label class="field-label" for="slot-date">{{ t('agenda.slots.date') }}</label>
    <input
      id="slot-date"
      class="field sm:max-w-xs"
      type="date"
      [min]="minDate"
      [ngModel]="date()"
      (ngModelChange)="date.set($event)"
    />

    <p class="field-label mt-4" id="slot-label">{{ t('agenda.slots.time') }}</p>
    @if (loading()) {
      <div class="flex flex-wrap gap-2" aria-hidden="true">
        @for (n of [1, 2, 3, 4, 5, 6]; track n) {
          <div class="skeleton h-9 w-[72px] rounded-full"></div>
        }
      </div>
    } @else if (error()) {
      <app-error-note [message]="error()" />
    } @else if (slots().length === 0) {
      <p class="text-small text-muted">
        {{ t(closed() ? 'agenda.slots.closed' : 'agenda.slots.none') }}
      </p>
    } @else {
      <div class="flex flex-wrap gap-2" role="group" aria-labelledby="slot-label">
        @for (slot of slots(); track slot.startsAt) {
          <button
            type="button"
            class="chip tabular-nums"
            [attr.aria-pressed]="slot.startsAt === startsAt()"
            (click)="startsAt.set(slot.startsAt)"
          >
            {{ slot.time }}
          </button>
        }
      </div>
    }
  `,
})
export class ClinicSlotPicker {
  private readonly api = inject(ClinicApi);
  protected readonly t = t;
  protected readonly minDate = deviceToday();

  readonly branchId = input<number | null>(null);
  readonly optometristId = input<number | null>(null);
  readonly durationMinutes = input(30);
  readonly date = model<Day>(this.minDate);
  readonly startsAt = model<string | null>(null);

  protected readonly slots = signal<Slot[]>([]);
  protected readonly closed = signal(false);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  constructor() {
    effect((onCleanup) => {
      const query = {
        date: this.date(),
        branchId: this.branchId() ?? undefined,
        optometristId: this.optometristId() ?? undefined,
        durationMinutes: this.durationMinutes(),
      };
      if (!query.date || this.branchId() === null) return;
      let stale = false;
      onCleanup(() => (stale = true));
      this.loading.set(true);
      this.error.set('');
      this.api
        .availability(query)
        .then((availability) => {
          if (stale) return;
          this.slots.set(availability.slots);
          this.closed.set(availability.closed);
          const chosen = untracked(() => this.startsAt());
          if (chosen && !availability.slots.some((slot) => slot.startsAt === chosen)) {
            this.startsAt.set(null);
          }
        })
        .catch((reason: unknown) => {
          if (!stale) this.error.set(apiErrorMessage(reason));
        })
        .finally(() => {
          if (!stale) this.loading.set(false);
        });
    });
  }
}
