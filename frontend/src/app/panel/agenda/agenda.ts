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
  Appointment,
  AppointmentStatus,
  AppointmentList,
  Day,
  ReminderResult,
} from '../../core/models/clinic';
import { Branch, StaffOption } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { liveRefresh } from '../../core/services/live-refresh';
import { ClinicApi } from '../../core/services/clinic-api';
import { Toasts } from '../../core/services/toast';
import { addDays, weekdayDay, weekdayDayMonth, weekOf } from '../../core/utils/calendar';
import {
  appointmentName,
  canEditExams,
  countsByDay,
  dayIn,
  groupByDay,
  isOpenAppointment,
  isOptometrist,
  nextStatuses,
  statusBadge,
  todayIn,
  weekRange,
} from '../../core/utils/clinic';
import { clockTime, minutesBetween } from '../../core/utils/dates';
import { apiErrorCode, apiErrorMessage } from '../../core/utils/format';
import { formatPhone, whatsappLink } from '../../core/utils/mexico';
import { CalendarGrid } from '../../shared/components/calendar-grid/calendar-grid';
import { ClinicBranchPicker } from '../../shared/components/clinic-branch-picker/clinic-branch-picker';
import { ClinicSlotPicker } from '../../shared/components/clinic-slot-picker/clinic-slot-picker';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { Segmented, SegmentedOption } from '../../shared/components/segmented/segmented';

type View = 'day' | 'week';
type ModalMode = 'view' | 'reschedule' | 'cancel';

const NEXT_ACTION: Partial<Record<AppointmentStatus, AppointmentStatus>> = {
  scheduled: 'confirmed',
  confirmed: 'arrived',
  arrived: 'done',
};

/** Agenda por día o por semana, por sucursal y optometrista. */
@Component({
  selector: 'app-agenda',
  imports: [
    FormsModule,
    RouterLink,
    CalendarGrid,
    ClinicBranchPicker,
    ClinicSlotPicker,
    ErrorNote,
    Icon,
    Modal,
    Segmented,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agenda.html',
})
export class AgendaPage {
  private readonly api = inject(ClinicApi);
  private readonly catalog = inject(Api);
  private readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly statusBadge = statusBadge;
  protected readonly appointmentName = appointmentName;
  protected readonly nextStatuses = nextStatuses;
  protected readonly weekdayDay = weekdayDay;
  protected readonly formatPhone = formatPhone;
  protected readonly clockTime = clockTime;

  readonly date = input<string | undefined>();

  protected readonly branchId = signal<number | null>(null);
  protected readonly branches = signal<Branch[]>([]);
  protected readonly staff = signal<StaffOption[]>([]);
  protected readonly optometristId = signal<number | null>(null);
  protected readonly view = signal<View | null>('day');
  protected readonly selected = signal<Day>('');
  protected readonly list = signal<AppointmentList | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly current = signal<Appointment | null>(null);
  protected readonly mode = signal<ModalMode>('view');
  protected readonly busy = signal(false);
  protected readonly modalError = signal('');
  protected readonly reminder = signal<ReminderResult | null>(null);
  protected readonly slotTaken = signal(false);
  protected readonly newDate = signal<Day>('');
  protected readonly newStart = signal<string | null>(null);

  protected readonly views: SegmentedOption<View>[] = [
    { value: 'day', label: t('agenda.view.day') },
    { value: 'week', label: t('agenda.view.week') },
  ];

  protected readonly timezone = computed(
    () =>
      this.list()?.timezone ??
      this.branches().find((branch) => branch.id === this.branchId())?.timezone ??
      Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  protected readonly today = computed(() => todayIn(this.timezone()));
  protected readonly weekDays = computed(() => weekOf(this.selected() || this.today()));
  protected readonly weeks = computed(() => [this.weekDays()]);
  protected readonly range = computed(() => weekRange(this.selected() || this.today()));
  protected readonly items = computed(() => this.list()?.items ?? []);
  protected readonly byDay = computed(() => groupByDay(this.items(), this.timezone()));
  protected readonly counts = computed(() => countsByDay(this.items(), this.timezone()));
  protected readonly dayItems = computed(() => this.byDay()[this.selected()] ?? []);
  protected readonly weekColumns = computed(() =>
    this.weekDays().map((day) => ({ day, items: this.byDay()[day] ?? [] })),
  );
  protected readonly optometrists = computed(() => this.staff().filter(isOptometrist));
  protected readonly canExam = computed(() => canEditExams(this.auth.user()?.role));

  protected readonly modalTitle = computed(() => {
    const item = this.current();
    return item ? appointmentName(item) : '';
  });
  protected readonly modalSubtitle = computed(() => {
    const item = this.current();
    return item ? this.whenLong(item) : '';
  });

  protected readonly title = computed(() => {
    const day = this.selected();
    if (!day) return '';
    if (this.view() === 'week') {
      const { from, to } = this.range();
      return `${weekdayDayMonth(from)} – ${weekdayDayMonth(to)}`;
    }
    return weekdayDayMonth(day);
  });

  constructor() {
    void this.loadStaff();
    liveRefresh(
      'panel',
      ['appointment.updated'],
      () => this.refresh(),
      (event) => event.branchId === this.branchId(),
    );
    effect(() => {
      const branchId = this.branchId();
      const branches = this.branches();
      if (branchId === null || untracked(() => this.selected())) return;
      const zone = branches.find((branch) => branch.id === branchId)?.timezone;
      this.selected.set(untracked(() => this.date()) || todayIn(zone ?? this.timezone()));
    });
    effect(() => {
      const requested = this.date();
      if (requested) untracked(() => this.selected.set(requested));
    });
    effect(() => {
      const branchId = this.branchId();
      const optometristId = this.optometristId();
      const { from, to } = this.range();
      const day = this.selected();
      if (branchId !== null && day) {
        untracked(() => void this.load(branchId, optometristId, from, to));
      }
    });
  }

  private async loadStaff(): Promise<void> {
    try {
      this.staff.set(await this.catalog.staffOptions());
    } catch {
      this.staff.set([]);
    }
  }

  protected onBranches(branches: Branch[]): void {
    this.branches.set(branches);
  }

  private async load(
    branchId: number,
    optometristId: number | null,
    from: Day,
    to: Day,
  ): Promise<void> {
    this.loading.set(this.list() === null);
    this.error.set('');
    try {
      this.list.set(
        await this.api.appointments({
          branchId,
          from,
          to,
          optometristId: optometristId ?? undefined,
        }),
      );
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected refresh(): void {
    const branchId = this.branchId();
    if (branchId === null) return;
    const { from, to } = this.range();
    void this.load(branchId, this.optometristId(), from, to);
  }

  protected shift(direction: 1 | -1): void {
    const step = this.view() === 'week' ? 7 : 1;
    this.selected.set(addDays(this.selected(), direction * step));
  }

  protected goToday(): void {
    this.selected.set(this.today());
  }

  protected pickDay(day: string): void {
    if (day) this.selected.set(day);
  }

  protected selectView(view: View | null): void {
    this.view.set(view);
  }

  protected setOptometrist(value: string): void {
    this.optometristId.set(value ? Number(value) : null);
  }

  protected timeRange(item: Appointment): string {
    return `${clockTime(item.startsAt, this.timezone())} – ${clockTime(item.endsAt, this.timezone())}`;
  }

  protected whenLong(item: Appointment): string {
    return `${weekdayDayMonth(dayIn(item.startsAt, this.timezone()))} · ${this.timeRange(item)}`;
  }

  protected nextAction(item: Appointment): AppointmentStatus | null {
    return NEXT_ACTION[item.status] ?? null;
  }

  protected isOpen(item: Appointment): boolean {
    return isOpenAppointment(item.status);
  }

  protected phoneOf(item: Appointment): string | null {
    return item.patient?.phone ?? item.customerPhone;
  }

  protected whatsappOf(item: Appointment): string | null {
    const phone = this.phoneOf(item);
    return phone ? whatsappLink(phone) : null;
  }

  protected open(item: Appointment): void {
    this.current.set(item);
    this.mode.set('view');
    this.modalError.set('');
    this.reminder.set(null);
    this.slotTaken.set(false);
  }

  protected close(): void {
    this.current.set(null);
  }

  private replace(updated: Appointment): void {
    this.list.update((list) =>
      list
        ? { ...list, items: list.items.map((item) => (item.id === updated.id ? updated : item)) }
        : list,
    );
    if (this.current()?.id === updated.id) this.current.set(updated);
  }

  protected async setStatus(item: Appointment, status: AppointmentStatus): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.modalError.set('');
    this.error.set('');
    try {
      this.replace(await this.api.setAppointmentStatus(item.id, status));
      this.toasts.success(t(`agenda.statusDone.${status}`));
      if (status === 'cancelled' || status === 'done') this.mode.set('view');
    } catch (reason) {
      const message = apiErrorMessage(reason);
      if (this.current()) this.modalError.set(message);
      else this.error.set(message);
    } finally {
      this.busy.set(false);
    }
  }

  protected startReschedule(item: Appointment): void {
    this.newDate.set(dayIn(item.startsAt, this.timezone()));
    this.newStart.set(null);
    this.slotTaken.set(false);
    this.modalError.set('');
    this.mode.set('reschedule');
  }

  protected duration(item: Appointment): number {
    return minutesBetween(item.startsAt, item.endsAt);
  }

  protected async reschedule(item: Appointment, force = false): Promise<void> {
    const startsAt = this.newStart();
    if (!startsAt || this.busy()) return;
    this.busy.set(true);
    this.modalError.set('');
    this.slotTaken.set(false);
    try {
      this.replace(
        await this.api.updateAppointment(item.id, { startsAt, force: force || undefined }),
      );
      this.toasts.success(t('agenda.reschedule.done'));
      this.mode.set('view');
      this.refresh();
    } catch (reason) {
      if (apiErrorCode(reason) === 'SLOT_TAKEN') {
        this.slotTaken.set(true);
      } else {
        this.modalError.set(apiErrorMessage(reason));
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected async remind(item: Appointment): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.modalError.set('');
    try {
      const result = await this.api.remindAppointment(item.id);
      this.reminder.set(result);
      this.replace({ ...item, reminderSentAt: result.reminderSentAt ?? item.reminderSentAt });
      if (result.sent) this.toasts.success(t('agenda.remind.sent'));
    } catch (reason) {
      this.modalError.set(apiErrorMessage(reason));
    } finally {
      this.busy.set(false);
    }
  }
}
