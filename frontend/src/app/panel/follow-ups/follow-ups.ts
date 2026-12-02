import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { t, tCount } from '../../core/i18n/i18n';
import {
  Birthday,
  CrmSummary,
  Day,
  FollowUp,
  FollowUpDue,
  FollowUpType,
  Patient,
} from '../../core/models/clinic';
import { Branch } from '../../core/models/models';
import { ClinicApi } from '../../core/services/clinic-api';
import { Paged } from '../../core/services/paged';
import { Toasts } from '../../core/services/toast';
import { addDays } from '../../core/utils/calendar';
import { dueLabel, dueState, todayIn } from '../../core/utils/clinic';
import { apiErrorMessage } from '../../core/utils/format';
import { formatPhone } from '../../core/utils/mexico';
import { Avatar } from '../../shared/components/avatar/avatar';
import { ClinicBranchPicker } from '../../shared/components/clinic-branch-picker/clinic-branch-picker';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { PatientSearch } from '../../shared/components/patient-search/patient-search';

type Filter = 'pending' | 'today' | 'overdue' | 'upcoming' | 'all';
type Action = 'done' | 'snooze' | 'dismiss' | 'create';

const FILTERS: Filter[] = ['pending', 'today', 'overdue', 'upcoming', 'all'];
const TYPES: FollowUpType[] = [
  'annual_exam',
  'contact_lens_refill',
  'warranty',
  'portal_lead',
  'reservation',
  'pickup',
  'custom',
];

const DUE_BY_FILTER: Record<Filter, FollowUpDue | undefined> = {
  pending: undefined,
  today: 'today',
  overdue: 'overdue',
  upcoming: 'upcoming',
  all: 'all',
};

/** A quién buscar hoy: seguimientos pendientes, cumpleaños y alta de seguimientos propios. */
@Component({
  selector: 'app-follow-ups',
  imports: [
    FormsModule,
    RouterLink,
    Avatar,
    ClinicBranchPicker,
    ErrorNote,
    Icon,
    Modal,
    PatientSearch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './follow-ups.html',
})
export class FollowUpsPage {
  private readonly api = inject(ClinicApi);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly filters = FILTERS;
  protected readonly types = TYPES;
  protected readonly formatPhone = formatPhone;
  protected readonly dueLabel = dueLabel;

  readonly patientId = input<string | undefined>();

  protected readonly list = new Paged<FollowUp>();
  protected readonly branchId = signal<number | null>(null);
  protected readonly branches = signal<Branch[]>([]);
  protected readonly filter = signal<Filter>('pending');
  protected readonly type = signal<FollowUpType | ''>('');
  protected readonly summary = signal<CrmSummary | null>(null);
  protected readonly birthdays = signal<Birthday[] | null>(null);
  protected readonly focusPatient = signal<Patient | null>(null);
  protected readonly error = signal('');

  protected readonly action = signal<Action | null>(null);
  protected readonly target = signal<FollowUp | null>(null);
  protected readonly saving = signal(false);
  protected readonly modalError = signal('');
  protected result = '';
  protected readonly snoozeDay = signal<Day>('');
  protected readonly createPatient = signal<Patient | null>(null);
  protected createNote = '';
  protected readonly createDay = signal<Day>('');

  protected readonly timezone = computed(
    () =>
      this.branches().find((branch) => branch.id === this.branchId())?.timezone ??
      Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  protected readonly today = computed(() => todayIn(this.timezone()));

  constructor() {
    effect(() => {
      const id = Number(this.patientId());
      untracked(() => void this.loadFocus(id));
    });
    effect(() => {
      const branchId = this.branchId();
      const filter = this.filter();
      const type = this.type();
      const patientId = Number(this.patientId()) || undefined;
      if (branchId === null) return;
      untracked(() => {
        void this.list.load((page) =>
          this.api.followUps({
            status: 'pending',
            due: DUE_BY_FILTER[filter],
            type: type || undefined,
            branchId,
            patientId,
            page,
            limit: 20,
          }),
        );
      });
    });
    effect(() => {
      const branchId = this.branchId();
      if (branchId !== null) untracked(() => void this.loadSide(branchId));
    });
  }

  private async loadFocus(id: number): Promise<void> {
    if (!id) {
      this.focusPatient.set(null);
      return;
    }
    try {
      this.focusPatient.set(await this.api.patient(id));
    } catch {
      this.focusPatient.set(null);
    }
  }

  private async loadSide(branchId: number): Promise<void> {
    try {
      const [summary, birthdays] = await Promise.all([
        this.api.crmSummary(branchId),
        this.api.birthdays(7, branchId),
      ]);
      this.summary.set(summary);
      this.birthdays.set(birthdays);
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    }
  }

  protected onBranches(branches: Branch[]): void {
    this.branches.set(branches);
  }

  protected count(filter: Filter): number | null {
    const summary = this.summary();
    if (!summary) return null;
    if (filter === 'today') return summary.followUpsToday;
    if (filter === 'overdue') return summary.overdue;
    return null;
  }

  protected showProspects(): void {
    this.type.set('portal_lead');
    this.filter.set('all');
  }

  protected kind(item: FollowUp): string {
    return dueState(item.dueOn, this.today()).kind;
  }

  protected whatsappNote(item: FollowUp): string {
    return item.patient?.phone ? t('crm.noConsent') : t('crm.noPhone');
  }

  protected birthdayWhen(item: Birthday): string {
    if (item.daysUntil === 0) return t('crm.birthdays.today');
    if (item.daysUntil === 1) return t('crm.birthdays.tomorrow');
    return t('crm.birthdays.inDays', { days: item.daysUntil });
  }

  protected retry(): void {
    const branchId = this.branchId();
    if (branchId !== null) void this.loadSide(branchId);
    void this.list.refresh();
  }

  protected openAction(action: Action, item: FollowUp | null = null): void {
    this.action.set(action);
    this.target.set(item);
    this.modalError.set('');
    this.result = '';
    this.snoozeDay.set(addDays(this.today(), 1));
    this.createPatient.set(null);
    this.createNote = '';
    this.createDay.set(this.today());
  }

  protected closeAction(): void {
    this.action.set(null);
  }

  protected quickSnooze(days: number): void {
    this.snoozeDay.set(addDays(this.today(), days));
  }

  protected async submit(): Promise<void> {
    const action = this.action();
    const item = this.target();
    if (!action || this.saving()) return;
    this.saving.set(true);
    this.modalError.set('');
    try {
      if (action === 'create') {
        const patient = this.createPatient();
        if (!patient || !this.createNote.trim()) {
          this.modalError.set(t('crm.new.errors.missing'));
          return;
        }
        await this.api.createFollowUp({
          patientId: patient.id,
          dueOn: this.createDay(),
          note: this.createNote.trim(),
        });
        this.toasts.success(t('crm.new.saved'));
      } else if (item) {
        if (action === 'done')
          await this.api.completeFollowUp(item.id, this.result.trim() || undefined);
        else if (action === 'snooze') await this.api.snoozeFollowUp(item.id, this.snoozeDay());
        else await this.api.dismissFollowUp(item.id);
        this.toasts.success(t(`crm.${action}.saved`));
      }
      this.action.set(null);
      this.retry();
    } catch (reason) {
      this.modalError.set(apiErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }
}
