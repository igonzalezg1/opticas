import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  model,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../../core/i18n/i18n';
import { Branch } from '../../../core/models/models';
import { Api } from '../../../core/services/api';
import { Auth } from '../../../core/services/auth';

/**
 * Selector de sucursal para quien trabaja en varias. Elige la del usuario (o la primera activa)
 * y avisa con `loaded` cuando tiene la lista; si solo hay una, no se muestra.
 *
 *   <clinic-branch-picker [(value)]="branchId" (loaded)="branches.set($event)" />
 */
@Component({
  selector: 'clinic-branch-picker',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block empty:hidden' },
  template: `
    @if (visible()) {
      <label class="sr-only" for="clinic-branch">{{ t('agenda.branch') }}</label>
      <select
        id="clinic-branch"
        class="field min-h-10 py-1.5 sm:w-auto"
        [ngModel]="value()"
        (ngModelChange)="value.set($event)"
      >
        @for (branch of branches(); track branch.id) {
          <option [ngValue]="branch.id">{{ branch.name }}</option>
        }
      </select>
    }
  `,
})
export class ClinicBranchPicker {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly t = t;

  readonly value = model<number | null>(null);
  readonly loaded = output<Branch[]>();

  protected readonly branches = signal<Branch[]>([]);
  protected readonly visible = computed(
    () => this.auth.user()?.branchId == null && this.branches().length > 1,
  );

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const active = (await this.api.branches()).filter((branch) => branch.active);
      this.branches.set(active);
      const own = this.auth.user()?.branchId;
      const current = this.value();
      const chosen =
        active.find((branch) => branch.id === current) ??
        active.find((branch) => branch.id === own) ??
        active[0];
      this.loaded.emit(active);
      if (chosen) this.value.set(chosen.id);
    } catch {
      this.loaded.emit([]);
    }
  }
}
