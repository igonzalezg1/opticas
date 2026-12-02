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
import { Router, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { Exam, Patient, PatientDetail, TimelineItem } from '../../core/models/clinic';
import { Branch } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { ClinicApi } from '../../core/services/clinic-api';
import { Toasts } from '../../core/services/toast';
import { canEditExams, dayIn } from '../../core/utils/clinic';
import { calendarDate, longDate, sessionWhen } from '../../core/utils/dates';
import { apiErrorMessage } from '../../core/utils/format';
import { formatPhone, pesos, whatsappLink } from '../../core/utils/mexico';
import { describeEye, describePrescription } from '../../core/utils/prescription';
import { sectionsFor } from '../../core/utils/sections';
import { Avatar } from '../../shared/components/avatar/avatar';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { PatientForm } from '../../shared/components/patient-form/patient-form';
import { Segmented, SegmentedOption } from '../../shared/components/segmented/segmented';

type Tab = 'exams' | 'timeline' | 'data' | 'history';

const TIMELINE_ICONS: Record<TimelineItem['type'], string> = {
  exam: 'eye',
  sale: 'shopping-bag',
  lab_order: 'beaker',
  reservation: 'inbox-arrow-down',
  appointment: 'calendar-days',
};

/** Ficha del paciente: resumen, exámenes, historial, datos y antecedentes. */
@Component({
  selector: 'app-patient-detail',
  imports: [RouterLink, Avatar, ErrorNote, Icon, Modal, PatientForm, Segmented],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patient-detail.html',
})
export class PatientDetailPage {
  private readonly api = inject(ClinicApi);
  private readonly catalog = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly pesos = pesos;
  protected readonly formatPhone = formatPhone;
  protected readonly describeEye = describeEye;
  protected readonly describePrescription = describePrescription;
  protected readonly calendarDate = calendarDate;
  protected readonly timelineIcons = TIMELINE_ICONS;

  readonly id = input.required<string>();

  protected readonly patient = signal<PatientDetail | null>(null);
  protected readonly branches = signal<Branch[]>([]);
  protected readonly exams = signal<Exam[] | null>(null);
  protected readonly timeline = signal<TimelineItem[] | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly tabError = signal('');
  protected readonly tab = signal<Tab | null>('exams');
  protected readonly confirmingDelete = signal(false);
  protected readonly deleting = signal(false);

  protected readonly tabs = computed<SegmentedOption<Tab>[]>(() => [
    { value: 'exams', label: t('patients.detail.tabs.exams') },
    { value: 'timeline', label: t('patients.detail.tabs.timeline') },
    { value: 'data', label: t('patients.detail.tabs.data') },
    { value: 'history', label: t('patients.detail.tabs.history') },
  ]);

  private readonly role = computed(() => this.auth.user()?.role);
  protected readonly canExam = computed(() => canEditExams(this.role()));
  protected readonly isOwner = computed(() => this.role() === 'owner');
  protected readonly canSell = computed(() =>
    sectionsFor(this.role()).some((section) => section.path === '/panel/sales'),
  );

  protected readonly timezone = computed(() => {
    const branches = this.branches();
    const branchId = this.patient()?.branchId;
    return (
      branches.find((branch) => branch.id === branchId)?.timezone ??
      branches[0]?.timezone ??
      Intl.DateTimeFormat().resolvedOptions().timeZone
    );
  });

  protected readonly whatsapp = computed(() => {
    const phone = this.patient()?.phone;
    return phone ? whatsappLink(phone) : null;
  });

  protected readonly details = computed(() => {
    const patient = this.patient();
    if (!patient) return [];
    return [
      patient.occupation,
      patient.birthDate ? calendarDate(patient.birthDate) : null,
      patient.email,
    ].filter((item): item is string => !!item);
  });

  constructor() {
    effect(() => {
      const id = Number(this.id());
      untracked(() => void this.load(id));
    });
    effect(() => {
      const tab = this.tab();
      if (tab === 'timeline' && this.timeline() === null) untracked(() => void this.loadTimeline());
    });
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    this.exams.set(null);
    this.timeline.set(null);
    this.tab.set('exams');
    try {
      const [patient, branches, exams] = await Promise.all([
        this.api.patient(id),
        this.catalog.branches(),
        this.api.patientExams(id),
      ]);
      this.patient.set(patient);
      this.branches.set(branches);
      this.exams.set(exams);
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  private async loadTimeline(): Promise<void> {
    this.tabError.set('');
    try {
      this.timeline.set(await this.api.patientTimeline(Number(this.id())));
    } catch (reason) {
      this.tabError.set(apiErrorMessage(reason));
    }
  }

  protected examDay(exam: Exam): string {
    return calendarDate(dayIn(exam.examinedAt, this.timezone()));
  }

  protected dayOf(iso: string): string {
    return dayIn(iso, this.timezone());
  }

  protected whenLong(iso: string): string {
    return longDate(iso, this.timezone());
  }

  protected whenSession(iso: string): string {
    return sessionWhen(iso, this.timezone());
  }

  protected link(
    item: TimelineItem,
  ): { commands: unknown[]; query: Record<string, string> } | null {
    switch (item.type) {
      case 'exam':
        return { commands: ['/panel/exams', item.id], query: {} };
      case 'sale':
        return { commands: ['/panel/sales', item.id], query: {} };
      case 'lab_order':
        return { commands: ['/panel/lab', item.id], query: {} };
      case 'reservation':
        return { commands: ['/panel/reservations', item.id], query: {} };
      default:
        return { commands: ['/panel/agenda'], query: { date: dayIn(item.at, this.timezone()) } };
    }
  }

  protected onSaved(saved: Patient): void {
    this.patient.update((current) => (current ? { ...current, ...saved } : current));
    this.toasts.success(t('patients.detail.saved'));
  }

  protected async remove(): Promise<void> {
    if (this.deleting()) return;
    this.deleting.set(true);
    try {
      await this.api.deletePatient(Number(this.id()));
      this.toasts.success(t('patients.detail.delete.done'));
      await this.router.navigateByUrl('/panel/patients');
    } catch (reason) {
      this.confirmingDelete.set(false);
      this.tabError.set(apiErrorMessage(reason));
    } finally {
      this.deleting.set(false);
    }
  }
}
