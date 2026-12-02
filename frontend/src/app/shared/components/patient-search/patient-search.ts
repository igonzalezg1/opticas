import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { Patient } from '../../../core/models/clinic';
import { ClinicApi } from '../../../core/services/clinic-api';
import { formatPhone } from '../../../core/utils/mexico';
import { Avatar } from '../avatar/avatar';

const DEBOUNCE_MS = 250;

/**
 * Busca pacientes por nombre, teléfono o correo y avisa con `picked` cuál se eligió.
 *
 *   <patient-search (picked)="patient.set($event)" />
 */
@Component({
  selector: 'patient-search',
  imports: [Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block' },
  template: `
    <label class="field-label" [for]="inputId()">{{ label() || t('patients.search.label') }}</label>
    <input
      #box
      [id]="inputId()"
      class="field"
      type="search"
      autocomplete="off"
      role="combobox"
      aria-autocomplete="list"
      [attr.aria-expanded]="open()"
      [placeholder]="t('patients.search.placeholder')"
      [value]="query()"
      (input)="onInput(box.value)"
      (keydown.enter)="pickFirst($event)"
      (keydown.escape)="open.set(false)"
    />
    @if (open()) {
      <ul
        class="card absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto py-1 shadow-pop"
        role="listbox"
      >
        @if (loading()) {
          <li class="px-4 py-3 text-sm text-muted">{{ t('common.loading') }}</li>
        } @else {
          @for (patient of results(); track patient.id) {
            <li role="option" [attr.aria-selected]="false">
              <button type="button" class="row-link" (click)="pick(patient)">
                <app-avatar [name]="patient.fullName" [size]="36" [colorKey]="patient.id" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-semibold">{{ patient.fullName }}</span>
                  <span class="text-small block truncate text-muted">
                    {{ patient.phone ? formatPhone(patient.phone) : t('patients.noPhone') }}
                  </span>
                </span>
              </button>
            </li>
          } @empty {
            <li class="px-4 py-3 text-sm text-muted">{{ t('patients.search.empty') }}</li>
          }
        }
      </ul>
    }
  `,
})
export class PatientSearch {
  private readonly api = inject(ClinicApi);
  protected readonly t = t;
  protected readonly formatPhone = formatPhone;

  readonly label = input('');
  readonly inputId = input('patient-search');
  readonly picked = output<Patient>();

  protected readonly query = signal('');
  protected readonly results = signal<Patient[]>([]);
  protected readonly loading = signal(false);
  protected readonly open = signal(false);

  constructor() {
    effect((onCleanup) => {
      const q = this.query().trim();
      if (q.length < 2) {
        this.open.set(false);
        return;
      }
      this.loading.set(true);
      this.open.set(true);
      const timer = setTimeout(async () => {
        try {
          const page = await this.api.patients({ q, limit: 8 });
          if (this.query().trim() === q) this.results.set(page.items);
        } catch {
          this.results.set([]);
        } finally {
          this.loading.set(false);
        }
      }, DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected onInput(value: string): void {
    this.query.set(value);
  }

  protected pickFirst(event: Event): void {
    event.preventDefault();
    const first = this.results()[0];
    if (this.open() && !this.loading() && first) this.pick(first);
  }

  protected pick(patient: Patient): void {
    this.open.set(false);
    this.query.set('');
    this.picked.emit(patient);
  }
}
