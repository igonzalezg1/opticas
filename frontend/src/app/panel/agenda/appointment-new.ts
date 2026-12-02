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
import { Router, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { AppointmentPayload, AppointmentType, Day, Patient } from '../../core/models/clinic';
import { StaffOption } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { ClinicApi } from '../../core/services/clinic-api';
import { Toasts } from '../../core/services/toast';
import { deviceToday } from '../../core/utils/calendar';
import { isOptometrist } from '../../core/utils/clinic';
import { apiErrorCode, apiErrorMessage } from '../../core/utils/format';
import { formatPhone, normalizePhone } from '../../core/utils/mexico';
import { Avatar } from '../../shared/components/avatar/avatar';
import { ClinicBranchPicker } from '../../shared/components/clinic-branch-picker/clinic-branch-picker';
import { ClinicSlotPicker } from '../../shared/components/clinic-slot-picker/clinic-slot-picker';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { PatientSearch } from '../../shared/components/patient-search/patient-search';

const TYPES: AppointmentType[] = ['exam', 'pickup', 'adjustment', 'contact_lens', 'other'];
const DURATIONS = [15, 30, 45, 60, 90];

/** Nueva cita: paciente (o alguien que aún no lo es), optometrista, tipo y horario libre. */
@Component({
  selector: 'app-appointment-new',
  imports: [
    FormsModule,
    RouterLink,
    Avatar,
    ClinicBranchPicker,
    ClinicSlotPicker,
    ErrorNote,
    Icon,
    PatientSearch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './appointment-new.html',
})
export class AppointmentNewPage {
  private readonly api = inject(ClinicApi);
  private readonly catalog = inject(Api);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly types = TYPES;
  protected readonly durations = DURATIONS;
  protected readonly formatPhone = formatPhone;

  readonly patientId = input<string | undefined>();
  readonly date = input<string | undefined>();

  protected readonly patient = signal<Patient | null>(null);
  protected readonly guest = signal(false);
  protected readonly branchId = signal<number | null>(null);
  protected readonly staff = signal<StaffOption[]>([]);
  protected readonly optometristId = signal<number | null>(null);
  protected readonly duration = signal(30);
  protected readonly day = signal<Day>(deviceToday());
  protected readonly startsAt = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly slotTaken = signal(false);
  protected readonly optometrists = computed(() => this.staff().filter(isOptometrist));
  protected type: AppointmentType = 'exam';
  protected customerName = '';
  protected customerPhone = '';
  protected notes = '';

  constructor() {
    void this.loadStaff();
    effect(() => {
      const requested = this.date();
      if (requested) untracked(() => this.day.set(requested));
    });
    effect(() => {
      const id = Number(this.patientId());
      if (id) untracked(() => void this.loadPatient(id));
    });
  }

  private async loadStaff(): Promise<void> {
    try {
      this.staff.set(await this.catalog.staffOptions());
    } catch {
      this.staff.set([]);
    }
  }

  private async loadPatient(id: number): Promise<void> {
    try {
      this.patient.set(await this.api.patient(id));
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    }
  }

  protected setOptometrist(value: number | null): void {
    this.optometristId.set(value);
    this.startsAt.set(null);
  }

  protected setDuration(value: number): void {
    this.duration.set(Number(value));
    this.startsAt.set(null);
  }

  protected setGuest(guest: boolean): void {
    this.guest.set(guest);
    this.patient.set(null);
  }

  private validate(): string {
    if (this.guest()) {
      if (!this.customerName.trim()) return t('agenda.new.errors.name');
      if (!normalizePhone(this.customerPhone)) return t('agenda.new.errors.phone');
    } else if (!this.patient()) {
      return t('agenda.new.errors.patient');
    }
    return this.startsAt() ? '' : t('agenda.new.errors.time');
  }

  protected async save(force = false): Promise<void> {
    if (this.saving()) return;
    const problem = this.validate();
    this.error.set(problem);
    this.slotTaken.set(false);
    if (problem) return;
    this.saving.set(true);
    const payload: AppointmentPayload = {
      startsAt: this.startsAt() ?? '',
      branchId: this.branchId() ?? undefined,
      optometristId: this.optometristId() ?? undefined,
      durationMinutes: this.duration(),
      type: this.type,
      notes: this.notes.trim() || undefined,
      force: force || undefined,
    };
    const patient = this.patient();
    if (patient) payload.patientId = patient.id;
    else {
      payload.customerName = this.customerName.trim();
      payload.customerPhone = normalizePhone(this.customerPhone) ?? undefined;
    }
    try {
      await this.api.createAppointment(payload);
      this.toasts.success(t('agenda.new.saved'));
      await this.router.navigate(['/panel/agenda'], { queryParams: { date: this.day() } });
    } catch (reason) {
      if (apiErrorCode(reason) === 'SLOT_TAKEN') this.slotTaken.set(true);
      else this.error.set(apiErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }
}
