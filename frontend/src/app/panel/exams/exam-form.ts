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
import {
  ContactLensEye,
  Exam,
  ExamPayload,
  Keratometry,
  Patient,
  Prescription,
  VisualAcuity,
} from '../../core/models/clinic';
import { StaffOption } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { ClinicApi } from '../../core/services/clinic-api';
import { Toasts } from '../../core/services/toast';
import { deviceToday } from '../../core/utils/calendar';
import { canEditExams, defaultNextExam, isOptometrist, trimmed } from '../../core/utils/clinic';
import { apiErrorMessage } from '../../core/utils/format';
import {
  cleanPrescription,
  emptyPrescription,
  normalizePrescription,
  prescriptionHasData,
  prescriptionProblems,
} from '../../core/utils/prescription';
import { Checkbox } from '../../shared/components/checkbox/checkbox';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { ExamRxInput } from '../../shared/components/exam-rx-input/exam-rx-input';
import { ClinicBranchPicker } from '../../shared/components/clinic-branch-picker/clinic-branch-picker';

const REPLACEMENTS = ['daily', 'biweekly', 'monthly', 'yearly'] as const;

type ContactLensForm = {
  brand: string;
  power: number | null;
  cylinder: number | null;
  axis: number | null;
  add: number | null;
  baseCurve: number | null;
  diameter: number | null;
};

const emptyLens = (): ContactLensForm => ({
  brand: '',
  power: null,
  cylinder: null,
  axis: null,
  add: null,
  baseCurve: null,
  diameter: null,
});

const emptyForm = () => ({
  reason: '',
  diagnosis: '',
  recommendation: '',
  notes: '',
  acuity: {
    odUncorrected: '',
    osUncorrected: '',
    odCorrected: '',
    osCorrected: '',
    bothCorrected: '',
    near: '',
  },
  keratometry: {
    odK1: null as number | null,
    odK2: null as number | null,
    odAxis: null as number | null,
    osK1: null as number | null,
    osK2: null as number | null,
    osAxis: null as number | null,
  },
  iopRight: null as number | null,
  iopLeft: null as number | null,
  lens: { od: emptyLens(), os: emptyLens(), replacement: '', notes: '' },
});

type FormState = ReturnType<typeof emptyForm>;

const orEmpty = (value: string | null | undefined) => value ?? '';

function lensFrom(eye: ContactLensEye | undefined): ContactLensForm {
  return {
    brand: orEmpty(eye?.brand),
    power: eye?.power ?? null,
    cylinder: eye?.cylinder ?? null,
    axis: eye?.axis ?? null,
    add: eye?.add ?? null,
    baseCurve: eye?.baseCurve ?? null,
    diameter: eye?.diameter ?? null,
  };
}

function formFrom(exam: Exam): FormState {
  const acuity: VisualAcuity = exam.acuity ?? {};
  const keratometry: Keratometry = exam.keratometry ?? {};
  return {
    reason: orEmpty(exam.reason),
    diagnosis: orEmpty(exam.diagnosis),
    recommendation: orEmpty(exam.recommendation),
    notes: orEmpty(exam.notes),
    acuity: {
      odUncorrected: orEmpty(acuity.odUncorrected),
      osUncorrected: orEmpty(acuity.osUncorrected),
      odCorrected: orEmpty(acuity.odCorrected),
      osCorrected: orEmpty(acuity.osCorrected),
      bothCorrected: orEmpty(acuity.bothCorrected),
      near: orEmpty(acuity.near),
    },
    keratometry: {
      odK1: keratometry.odK1 ?? null,
      odK2: keratometry.odK2 ?? null,
      odAxis: keratometry.odAxis ?? null,
      osK1: keratometry.osK1 ?? null,
      osK2: keratometry.osK2 ?? null,
      osAxis: keratometry.osAxis ?? null,
    },
    iopRight: exam.iopRight,
    iopLeft: exam.iopLeft,
    lens: {
      od: lensFrom(exam.contactLens?.od),
      os: lensFrom(exam.contactLens?.os),
      replacement: orEmpty(exam.contactLens?.replacement),
      notes: orEmpty(exam.contactLens?.notes),
    },
  };
}

const lensHasData = (lens: ContactLensForm) =>
  lens.brand.trim() !== '' ||
  [lens.power, lens.cylinder, lens.axis, lens.add, lens.baseCurve, lens.diameter].some(
    (value) => value !== null,
  );

/** Captura y edición del examen de la vista. Solo optometrista y dueño. */
@Component({
  selector: 'app-exam-form',
  imports: [FormsModule, RouterLink, Checkbox, ClinicBranchPicker, ErrorNote, ExamRxInput, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './exam-form.html',
})
export class ExamFormPage {
  private readonly api = inject(ClinicApi);
  private readonly catalog = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly replacements = REPLACEMENTS;
  protected readonly today = deviceToday();

  readonly id = input.required<string>();
  readonly mode = input<'new' | 'edit'>('new');

  protected readonly patient = signal<Patient | null>(null);
  protected readonly exam = signal<Exam | null>(null);
  protected readonly lastExam = signal<Exam | null>(null);
  protected readonly optometrists = signal<StaffOption[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly prescription = signal<Prescription>(emptyPrescription());
  protected readonly previous = signal<Prescription>(emptyPrescription());
  protected readonly showPrevious = signal(false);
  protected readonly showKeratometry = signal(false);
  protected readonly showLens = signal(false);
  protected readonly noNextExam = signal(false);
  protected readonly branchId = signal<number | null>(null);
  protected form: FormState = emptyForm();
  protected nextExamOn = defaultNextExam(this.today);
  protected optometristId: number | null = null;

  protected readonly allowed = computed(() => canEditExams(this.auth.user()?.role));
  protected readonly isOwner = computed(() => this.auth.user()?.role === 'owner');
  protected readonly editing = computed(() => this.mode() === 'edit');
  protected readonly backLink = computed(() =>
    this.editing()
      ? ['/panel/exams', this.id()]
      : ['/panel/patients', this.patient()?.id ?? this.id()],
  );

  constructor() {
    effect(() => {
      const id = Number(this.id());
      const mode = this.mode();
      untracked(() => void this.load(id, mode));
    });
  }

  private async load(id: number, mode: 'new' | 'edit'): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      if (mode === 'edit') {
        const exam = await this.api.exam(id);
        const patient = await this.api.patient(exam.patientId);
        this.exam.set(exam);
        this.patient.set(patient);
        this.form = formFrom(exam);
        this.prescription.set(normalizePrescription(exam.prescription));
        if (exam.previousPrescription) {
          this.previous.set(normalizePrescription(exam.previousPrescription));
          this.showPrevious.set(true);
        }
        this.showKeratometry.set(!!exam.keratometry);
        this.showLens.set(!!exam.contactLens);
        this.noNextExam.set(exam.nextExamOn === null);
        this.nextExamOn = exam.nextExamOn ?? defaultNextExam(this.today);
      } else {
        const [patient, exams] = await Promise.all([
          this.api.patient(id),
          this.api.patientExams(id),
        ]);
        this.patient.set(patient);
        this.lastExam.set(exams[0] ?? null);
        this.branchId.set(patient.branchId);
      }
      if (this.isOwner()) {
        const staff = await this.catalog.staffOptions();
        this.optometrists.set(staff.filter(isOptometrist));
        this.optometristId = this.exam()?.optometrist.id ?? this.auth.user()?.id ?? null;
      }
    } catch (reason) {
      this.loadError.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected bringLast(): void {
    const last = this.lastExam();
    if (!last) return;
    this.previous.set(normalizePrescription(last.prescription));
    this.showPrevious.set(true);
  }

  protected useLastAsFinal(): void {
    const last = this.lastExam();
    if (last) this.prescription.set(normalizePrescription(last.prescription));
  }

  private payload(): ExamPayload {
    const { form } = this;
    const payload: ExamPayload = {
      prescription: cleanPrescription(this.prescription()),
      reason: form.reason.trim(),
      diagnosis: form.diagnosis.trim(),
      recommendation: form.recommendation.trim(),
      notes: form.notes.trim(),
    };
    if (this.showPrevious() && prescriptionHasData(this.previous())) {
      payload.previousPrescription = cleanPrescription(this.previous());
    }
    const acuity: VisualAcuity = {};
    for (const [key, value] of Object.entries(form.acuity)) {
      const text = trimmed(value);
      if (text) acuity[key as keyof VisualAcuity] = text;
    }
    if (Object.keys(acuity).length) payload.acuity = acuity;
    if (this.showKeratometry()) {
      const entries = Object.entries(form.keratometry).filter(([, value]) => value !== null);
      if (entries.length) payload.keratometry = Object.fromEntries(entries) as Keratometry;
    }
    if (form.iopRight !== null) payload.iopRight = form.iopRight;
    if (form.iopLeft !== null) payload.iopLeft = form.iopLeft;
    if (this.showLens() && (lensHasData(form.lens.od) || lensHasData(form.lens.os))) {
      const eye = (lens: ContactLensForm): ContactLensEye => ({
        ...lens,
        brand: trimmed(lens.brand) ?? null,
      });
      payload.contactLens = {
        od: eye(form.lens.od),
        os: eye(form.lens.os),
        replacement: form.lens.replacement || null,
        notes: trimmed(form.lens.notes) ?? null,
      };
    }
    payload.nextExamOn = this.noNextExam() ? null : this.nextExamOn || undefined;
    return payload;
  }

  protected async save(): Promise<void> {
    if (this.saving()) return;
    const rx = this.prescription();
    this.error.set('');
    if (!prescriptionHasData(rx)) {
      this.error.set(t('exams.form.errors.empty'));
      return;
    }
    if (Object.keys(prescriptionProblems(rx)).length) {
      this.error.set(t('exams.form.errors.invalid'));
      return;
    }
    this.saving.set(true);
    try {
      const patient = this.patient();
      const payload = this.payload();
      let saved: Exam;
      if (this.editing()) {
        if (this.isOwner() && this.optometristId !== null)
          payload.optometristId = this.optometristId;
        saved = await this.api.updateExam(Number(this.id()), payload);
      } else {
        payload.patientId = patient?.id;
        if (this.branchId() !== null) payload.branchId = this.branchId() ?? undefined;
        if (this.isOwner() && this.optometristId !== null)
          payload.optometristId = this.optometristId;
        saved = await this.api.createExam(payload);
      }
      this.toasts.success(t(this.editing() ? 'exams.form.updated' : 'exams.form.created'));
      await this.router.navigate(['/panel/exams', saved.id]);
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }
}
