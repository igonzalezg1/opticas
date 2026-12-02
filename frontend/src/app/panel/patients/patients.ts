import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t, tCount } from '../../core/i18n/i18n';
import { Patient } from '../../core/models/clinic';
import { ClinicApi } from '../../core/services/clinic-api';
import { Paged } from '../../core/services/paged';
import { formatPhone } from '../../core/utils/mexico';
import { Avatar } from '../../shared/components/avatar/avatar';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Segmented, SegmentedOption } from '../../shared/components/segmented/segmented';

type Scope = 'all' | 'patients' | 'prospects';

const DEBOUNCE_MS = 250;

/** Lista de pacientes con búsqueda y filtro de prospectos. */
@Component({
  selector: 'app-patients',
  imports: [RouterLink, Avatar, ErrorNote, Icon, Segmented],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patients.html',
})
export class PatientsPage {
  private readonly api = inject(ClinicApi);
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly formatPhone = formatPhone;

  protected readonly scopes: SegmentedOption<Scope>[] = [
    { value: 'all', label: t('patients.filter.all') },
    { value: 'patients', label: t('patients.filter.patients') },
    { value: 'prospects', label: t('patients.filter.prospects') },
  ];

  protected readonly list = new Paged<Patient>();
  protected readonly typed = signal('');
  protected readonly scope = signal<Scope | null>('all');
  private readonly query = signal('');

  constructor() {
    effect((onCleanup) => {
      const text = this.typed().trim();
      const timer = setTimeout(() => this.query.set(text), text ? DEBOUNCE_MS : 0);
      onCleanup(() => clearTimeout(timer));
    });
    effect(() => {
      const q = this.query();
      const scope = this.scope();
      const prospects = scope === 'prospects' ? true : scope === 'patients' ? false : undefined;
      void this.list.load((page) => this.api.patients({ q, prospects, page, limit: 20 }));
    });
  }

  protected get searching(): boolean {
    return this.query() !== '' || this.scope() !== 'all';
  }
}
