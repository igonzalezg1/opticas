import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../core/i18n/i18n';
import { Branch, BranchSchedule, MexicoState } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Toasts } from '../../core/services/toast';
import { apiErrorMessage } from '../../core/utils/format';
import { MapPoint, pointOf } from '../../core/utils/map';
import { addressLine } from '../../core/utils/mexico';
import { addressFromPostalCode, cleanPostalCode, isPostalCode } from '../../core/utils/postal';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { LocationMap } from '../../shared/components/location-map/location-map';
import { Modal } from '../../shared/components/modal/modal';
import { BranchScheduleEditor, scheduleProblem } from './branch-schedule';

const emptyForm = () => ({
  name: '',
  street: '',
  neighborhood: '',
  city: '',
  state: '',
  postalCode: '',
  phone: '',
  whatsapp: '',
  hours: '',
  timezone: '',
});

/** Las sucursales de la óptica: domicilio, contacto y zona horaria de cada una. */
@Component({
  selector: 'app-branches',
  imports: [FormsModule, BranchScheduleEditor, ErrorNote, Icon, LocationMap, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './branches.html',
})
export class BranchesPage {
  private readonly api = inject(Api);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly addressLine = addressLine;

  protected readonly branches = signal<Branch[]>([]);
  protected readonly states = signal<MexicoState[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly formError = signal('');
  protected readonly saving = signal(false);
  /** `null` = cerrado; `0` = sucursal nueva; otro = la que se edita. */
  protected readonly editingId = signal<number | null>(null);
  protected form = emptyForm();
  /** Colonias del código postal escrito; vacío mientras no se conoce. */
  protected readonly neighborhoods = signal<string[]>([]);
  protected readonly postalNote = signal('');
  protected readonly point = signal<MapPoint | null>(null);
  protected readonly schedule = signal<BranchSchedule | null>(null);

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [branches, states] = await Promise.all([this.api.branches(), this.api.states()]);
      this.branches.set(branches);
      this.states.set(states);
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected stateName(code: string | null): string {
    return this.states().find((state) => state.code === code)?.name ?? '';
  }

  protected place(branch: Branch): string {
    return (
      addressLine({ ...branch, state: this.stateName(branch.state) }) ||
      t('settings.branches.noAddress')
    );
  }

  protected open(branch?: Branch): void {
    this.formError.set('');
    this.form = branch
      ? {
          name: branch.name,
          street: branch.street ?? '',
          neighborhood: branch.neighborhood ?? '',
          city: branch.city ?? '',
          state: branch.state ?? '',
          postalCode: branch.postalCode ?? '',
          phone: branch.phone ?? '',
          whatsapp: branch.whatsapp ?? '',
          hours: branch.hours ?? '',
          timezone: branch.timezone,
        }
      : emptyForm();
    this.neighborhoods.set([]);
    this.postalNote.set('');
    this.point.set(branch ? pointOf(branch) : null);
    this.schedule.set(branch?.schedule ?? null);
    if (isPostalCode(this.form.postalCode)) void this.lookUp(this.form.postalCode, false);
    this.editingId.set(branch?.id ?? 0);
  }

  protected onPostalCode(raw: string): void {
    const code = cleanPostalCode(raw);
    this.form.postalCode = code;
    this.postalNote.set('');
    if (isPostalCode(code)) void this.lookUp(code, true);
    else this.neighborhoods.set([]);
  }

  /** Con `fill` el código llena el domicilio y mueve el mapa; sin él solo trae las colonias. */
  private async lookUp(code: string, fill: boolean): Promise<void> {
    if (fill) this.postalNote.set(t('location.searching'));
    try {
      const info = await this.api.postalCode(code);
      if (this.form.postalCode !== code) return;
      this.neighborhoods.set(info.neighborhoods);
      if (fill) {
        const { state, city, neighborhood } = addressFromPostalCode(this.form, info);
        this.form.city = city;
        this.form.neighborhood = neighborhood;
        if (state !== this.form.state) this.onState(state);
        this.point.set({ latitude: info.latitude, longitude: info.longitude });
        this.postalNote.set('');
      } else if (!this.point()) {
        this.point.set({ latitude: info.latitude, longitude: info.longitude });
      }
    } catch {
      if (this.form.postalCode !== code) return;
      this.neighborhoods.set([]);
      if (fill) this.postalNote.set(t('location.notFound'));
    }
  }

  /** Al elegir estado se propone su zona horaria. */
  protected onState(code: string): void {
    this.form.state = code;
    const state = this.states().find((item) => item.code === code);
    if (state) this.form.timezone = state.timezone;
  }

  protected timezones(): string[] {
    return [...new Set(this.states().map((state) => state.timezone))].sort();
  }

  protected async save(): Promise<void> {
    const id = this.editingId();
    if (id === null || this.saving() || this.form.name.trim().length < 2) return;
    const problem = scheduleProblem(this.schedule());
    this.formError.set(problem);
    if (problem) return;
    this.saving.set(true);
    const payload = {
      name: this.form.name.trim(),
      street: this.form.street.trim(),
      neighborhood: this.form.neighborhood.trim(),
      city: this.form.city.trim(),
      state: this.form.state || undefined,
      postalCode: this.form.postalCode.trim() || undefined,
      phone: this.form.phone.trim(),
      whatsapp: this.form.whatsapp.trim(),
      hours: this.form.hours.trim(),
      schedule: this.schedule(),
      timezone: this.form.timezone || undefined,
      ...(this.point() ?? {}),
    };
    try {
      if (id === 0) {
        const created = await this.api.createBranch(payload);
        this.branches.update((list) => [...list, created]);
        this.toasts.success(t('settings.branches.created'));
      } else {
        this.replace(await this.api.updateBranch(id, payload));
        this.toasts.success(t('settings.branches.saved'));
      }
      this.editingId.set(null);
    } catch (reason) {
      this.formError.set(apiErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }

  protected async toggle(branch: Branch): Promise<void> {
    this.error.set('');
    try {
      this.replace(await this.api.updateBranch(branch.id, { active: !branch.active }));
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    }
  }

  private replace(updated: Branch): void {
    this.branches.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
  }
}
