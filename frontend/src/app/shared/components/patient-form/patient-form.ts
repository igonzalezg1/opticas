import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { t } from '../../../core/i18n/i18n';
import {
  Patient,
  PatientConsent,
  PatientGender,
  PatientHistory,
  PatientPayload,
  PatientSource,
  Signature,
} from '../../../core/models/clinic';
import { FiscalData, MexicoState } from '../../../core/models/models';
import { Api } from '../../../core/services/api';
import { Auth } from '../../../core/services/auth';
import { ClinicApi } from '../../../core/services/clinic-api';
import { deviceToday } from '../../../core/utils/calendar';
import { trimmed } from '../../../core/utils/clinic';
import { calendarDate } from '../../../core/utils/dates';
import { INVOICING_ENABLED } from '../../../core/utils/features';
import { apiErrorBody, apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { normalizePhone } from '../../../core/utils/mexico';
import { addressFromPostalCode, cleanPostalCode, isPostalCode } from '../../../core/utils/postal';
import { Checkbox } from '../checkbox/checkbox';
import { ErrorNote } from '../error-note/error-note';
import { SignaturePad } from '../signature-pad/signature-pad';

const SOURCES: PatientSource[] = ['walk_in', 'portal', 'referral', 'campaign', 'other'];
const GENDERS: PatientGender[] = ['female', 'male', 'other'];

interface FormState {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  birthDate: string;
  gender: PatientGender | '';
  occupation: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
  postalCode: string;
  source: PatientSource;
  notes: string;
  marketingConsent: boolean;
  acceptPrivacy: boolean;
  signedBy: string;
  history: {
    diabetes: boolean;
    hypertension: boolean;
    glaucoma: boolean;
    cataracts: boolean;
    familyHistory: string;
    allergies: string;
    medications: string;
    eyeSurgeries: string;
    usesGlasses: boolean;
    usesContactLenses: boolean;
    screenHours: number | null;
    notes: string;
  };
  fiscal: FiscalData;
}

const emptyForm = (): FormState => ({
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  birthDate: '',
  gender: '',
  occupation: '',
  street: '',
  neighborhood: '',
  city: '',
  state: '',
  postalCode: '',
  source: 'walk_in',
  notes: '',
  marketingConsent: true,
  acceptPrivacy: false,
  signedBy: '',
  history: {
    diabetes: false,
    hypertension: false,
    glaucoma: false,
    cataracts: false,
    familyHistory: '',
    allergies: '',
    medications: '',
    eyeSurgeries: '',
    usesGlasses: false,
    usesContactLenses: false,
    screenHours: null,
    notes: '',
  },
  fiscal: { rfc: '', legalName: '', taxRegime: '', cfdiUse: '', postalCode: '' },
});

function formFrom(patient: Patient): FormState {
  const base = emptyForm();
  const history: PatientHistory = patient.history ?? {};
  return {
    ...base,
    firstName: patient.firstName,
    lastName: patient.lastName,
    phone: patient.phone ?? '',
    email: patient.email ?? '',
    birthDate: patient.birthDate ?? '',
    gender: patient.gender ?? '',
    occupation: patient.occupation ?? '',
    street: patient.street ?? '',
    neighborhood: patient.neighborhood ?? '',
    city: patient.city ?? '',
    state: patient.state ?? '',
    postalCode: patient.postalCode ?? '',
    source: patient.source,
    notes: patient.notes ?? '',
    marketingConsent: patient.marketingConsent,
    acceptPrivacy: false,
    history: {
      diabetes: history.diabetes ?? false,
      hypertension: history.hypertension ?? false,
      glaucoma: history.glaucoma ?? false,
      cataracts: history.cataracts ?? false,
      familyHistory: history.familyHistory ?? '',
      allergies: history.allergies ?? '',
      medications: history.medications ?? '',
      eyeSurgeries: history.eyeSurgeries ?? '',
      usesGlasses: history.usesGlasses ?? false,
      usesContactLenses: history.usesContactLenses ?? false,
      screenHours: history.screenHours ?? null,
      notes: history.notes ?? '',
    },
    fiscal: patient.fiscal ? { ...patient.fiscal } : base.fiscal,
  };
}

/**
 * Alta y edición de pacientes. `mode` elige qué secciones se capturan: todas (alta), solo los
 * datos o solo los antecedentes (pestañas de la ficha).
 *
 *   <patient-form mode="all" (saved)="open($event)" />
 */
@Component({
  selector: 'patient-form',
  imports: [FormsModule, RouterLink, Checkbox, ErrorNote, SignaturePad],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './patient-form.html',
})
export class PatientForm {
  private readonly api = inject(ClinicApi);
  private readonly catalog = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly t = t;
  protected readonly sources = SOURCES;
  protected readonly genders = GENDERS;
  protected readonly calendarDate = calendarDate;
  protected readonly invoicing = INVOICING_ENABLED;
  protected readonly today = deviceToday();

  readonly patient = input<Patient | null>(null);
  readonly mode = input<'all' | 'data' | 'history'>('all');
  readonly saved = output<Patient>();
  readonly cancelled = output<void>();

  protected readonly states = signal<MexicoState[]>([]);
  /** Colonias del código postal escrito; vacío mientras no se conoce. */
  protected readonly neighborhoods = signal<string[]>([]);
  protected readonly postalNote = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly phoneTakenId = signal<number | null>(null);
  protected readonly withFiscal = signal(false);
  protected form = emptyForm();

  protected readonly showData = computed(() => this.mode() !== 'history');
  protected readonly showHistory = computed(() => this.mode() !== 'data');
  protected readonly privacyDate = computed(() => this.patient()?.privacyAcceptedAt ?? null);
  protected readonly signedDate = computed(() => this.patient()?.privacySignedAt ?? null);
  protected readonly signature = signal<Signature | null>(null);
  protected readonly consentText = computed(() =>
    t('patients.form.consentText', { optica: this.auth.user()?.optica?.name ?? '' }),
  );
  /** La firma guardada, cuando se pide verla. */
  protected readonly consent = signal<PatientConsent | null>(null);
  protected readonly consentOpen = signal(false);

  constructor() {
    void this.loadStates();
    effect(() => {
      const patient = this.patient();
      untracked(() => {
        this.form = patient ? formFrom(patient) : emptyForm();
        this.neighborhoods.set([]);
        this.postalNote.set('');
        if (isPostalCode(this.form.postalCode)) void this.lookUp(this.form.postalCode, false);
        this.withFiscal.set(!!patient?.fiscal);
        this.signature.set(null);
        this.consent.set(null);
        this.consentOpen.set(false);
        this.errors.set({});
        this.error.set('');
        this.phoneTakenId.set(null);
      });
    });
  }

  protected onPostalCode(raw: string): void {
    const code = cleanPostalCode(raw);
    this.form.postalCode = code;
    this.postalNote.set('');
    if (isPostalCode(code)) void this.lookUp(code, true);
    else this.neighborhoods.set([]);
  }

  /** Con `fill` el código llena estado, municipio y colonia; sin él solo trae las colonias. */
  private async lookUp(code: string, fill: boolean): Promise<void> {
    if (fill) this.postalNote.set(t('location.searching'));
    try {
      const info = await this.catalog.postalCode(code);
      if (this.form.postalCode !== code) return;
      if (fill) Object.assign(this.form, addressFromPostalCode(this.form, info));
      this.neighborhoods.set(info.neighborhoods);
      this.postalNote.set('');
    } catch {
      if (this.form.postalCode !== code) return;
      this.neighborhoods.set([]);
      if (fill) this.postalNote.set(t('location.notFound'));
    }
  }

  private async loadStates(): Promise<void> {
    try {
      this.states.set(await this.catalog.states());
    } catch {
      this.states.set([]);
    }
  }

  protected async toggleConsent(): Promise<void> {
    if (this.consentOpen()) {
      this.consentOpen.set(false);
      return;
    }
    const patient = this.patient();
    if (!patient) return;
    try {
      if (!this.consent()) this.consent.set(await this.api.patientConsent(patient.id));
      this.consentOpen.set(true);
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    }
  }

  protected setFiscal(on: boolean): void {
    this.withFiscal.set(on);
  }

  private validate(): Record<string, string> {
    const errors: Record<string, string> = {};
    const { form } = this;
    if (this.showData()) {
      if (!form.firstName.trim()) errors['firstName'] = t('patients.form.errors.firstName');
      if (form.phone.trim() && !normalizePhone(form.phone)) {
        errors['phone'] = t('patients.form.errors.phone');
      }
      if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
        errors['email'] = t('patients.form.errors.email');
      }
      if (form.birthDate && form.birthDate > this.today) {
        errors['birthDate'] = t('patients.form.errors.birthDate');
      }
      if (form.postalCode.trim() && !/^\d{5}$/.test(form.postalCode.trim())) {
        errors['postalCode'] = t('patients.form.errors.postalCode');
      }
      if (this.withFiscal()) {
        const { rfc, legalName, taxRegime, cfdiUse, postalCode } = form.fiscal;
        if (
          !rfc.trim() ||
          !legalName.trim() ||
          !taxRegime.trim() ||
          !cfdiUse.trim() ||
          !postalCode.trim()
        ) {
          errors['fiscal'] = t('patients.form.errors.fiscal');
        }
      }
    }
    return errors;
  }

  private payload(allowDuplicate: boolean): PatientPayload {
    const { form } = this;
    const editing = this.patient() !== null;
    const payload: PatientPayload = {};
    if (this.showData()) {
      Object.assign(payload, {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        occupation: form.occupation.trim(),
        street: form.street.trim(),
        neighborhood: form.neighborhood.trim(),
        city: form.city.trim(),
        notes: form.notes.trim(),
        source: form.source,
        marketingConsent: form.marketingConsent,
        email: trimmed(form.email),
        birthDate: form.birthDate || undefined,
        gender: form.gender || undefined,
        state: form.state || undefined,
        postalCode: trimmed(form.postalCode),
      });
      const phone = form.phone.trim();
      if (phone || editing) payload.phone = phone;
      if (this.withFiscal()) {
        const { rfc, legalName, taxRegime, cfdiUse, postalCode } = form.fiscal;
        payload.fiscal = {
          rfc: rfc.trim().toUpperCase(),
          legalName: legalName.trim(),
          taxRegime: taxRegime.trim(),
          cfdiUse: cfdiUse.trim().toUpperCase(),
          postalCode: postalCode.trim(),
        };
      } else if (editing && this.patient()?.fiscal) {
        payload.fiscal = null;
      }
      if (form.acceptPrivacy) payload.acceptPrivacy = true;
      const signature = this.signature();
      if (signature) {
        payload.consent = {
          text: this.consentText(),
          signature: signature.path,
          signatureWidth: signature.width,
          signatureHeight: signature.height,
          signedBy: trimmed(form.signedBy),
        };
      }
      if (allowDuplicate) payload.allowDuplicate = true;
    }
    if (this.showHistory()) {
      const { history } = form;
      payload.history = {
        diabetes: history.diabetes,
        hypertension: history.hypertension,
        glaucoma: history.glaucoma,
        cataracts: history.cataracts,
        usesGlasses: history.usesGlasses,
        usesContactLenses: history.usesContactLenses,
        familyHistory: history.familyHistory.trim(),
        allergies: history.allergies.trim(),
        medications: history.medications.trim(),
        eyeSurgeries: history.eyeSurgeries.trim(),
        notes: history.notes.trim(),
        ...(history.screenHours === null ? {} : { screenHours: history.screenHours }),
      };
    }
    return payload;
  }

  protected async save(allowDuplicate = false): Promise<void> {
    if (this.saving()) return;
    const errors = this.validate();
    this.errors.set(errors);
    this.error.set('');
    this.phoneTakenId.set(null);
    if (Object.keys(errors).length) return;
    this.saving.set(true);
    try {
      const current = this.patient();
      const payload = this.payload(allowDuplicate);
      const saved = current
        ? await this.api.updatePatient(current.id, payload)
        : await this.api.createPatient(payload);
      this.saved.emit(saved);
    } catch (reason) {
      if (apiErrorCode(reason) === 'PHONE_TAKEN') {
        this.phoneTakenId.set(apiErrorBody<{ patientId: number }>(reason)?.patientId ?? null);
      } else {
        this.error.set(apiErrorMessage(reason));
      }
    } finally {
      this.saving.set(false);
    }
  }
}
