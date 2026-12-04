import { t } from '../../../core/i18n/i18n';
import {
  Patient,
  PatientGender,
  PatientHistory,
  PatientPayload,
  PatientSource,
  Signature,
} from '../../../core/models/clinic';
import { FiscalData } from '../../../core/models/models';
import { trimmed } from '../../../core/utils/clinic';
import { normalizePhone } from '../../../core/utils/mexico';

export const SOURCES: PatientSource[] = ['walk_in', 'portal', 'referral', 'campaign', 'other'];
export const GENDERS: PatientGender[] = ['female', 'male', 'other'];

export type PatientFormMode = 'all' | 'data' | 'history';

export interface PatientFormState {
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
  signature: Signature | null;
  signedBy: string;
  withFiscal: boolean;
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
    screenHours: string;
    notes: string;
  };
  fiscal: FiscalData;
}

export const emptyPatientForm = (): PatientFormState => ({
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
  signature: null,
  signedBy: '',
  withFiscal: false,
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
    screenHours: '',
    notes: '',
  },
  fiscal: { rfc: '', legalName: '', taxRegime: '', cfdiUse: '', postalCode: '' },
});

export function patientFormFrom(patient: Patient): PatientFormState {
  const base = emptyPatientForm();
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
    withFiscal: !!patient.fiscal,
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
      screenHours: history.screenHours === undefined ? '' : String(history.screenHours),
      notes: history.notes ?? '',
    },
    fiscal: patient.fiscal ? { ...patient.fiscal } : base.fiscal,
  };
}

/** Escribe `19930822` como `1993-08-22` mientras se teclea. */
export function maskBirthDate(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

function isRealDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

export function patientFormErrors(
  form: PatientFormState,
  mode: PatientFormMode,
  today: string
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (mode === 'history') return errors;
  if (!form.firstName.trim()) errors.firstName = t('patients.form.errors.firstName');
  if (form.phone.trim() && !normalizePhone(form.phone)) {
    errors.phone = t('patients.form.errors.phone');
  }
  if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
    errors.email = t('patients.form.errors.email');
  }
  if (form.birthDate) {
    if (!isRealDay(form.birthDate)) errors.birthDate = t('patients.form.errors.birthDateFormat');
    else if (form.birthDate > today) errors.birthDate = t('patients.form.errors.birthDate');
  }
  if (form.postalCode.trim() && !/^\d{5}$/.test(form.postalCode.trim())) {
    errors.postalCode = t('patients.form.errors.postalCode');
  }
  if (form.withFiscal) {
    const { rfc, legalName, taxRegime, cfdiUse, postalCode } = form.fiscal;
    if (![rfc, legalName, taxRegime, cfdiUse, postalCode].every((value) => value.trim())) {
      errors.fiscal = t('patients.form.errors.fiscal');
    }
  }
  return errors;
}

export function patientFormPayload(
  form: PatientFormState,
  mode: PatientFormMode,
  current: Patient | null,
  allowDuplicate: boolean,
  optica = ''
): PatientPayload {
  const editing = current !== null;
  const payload: PatientPayload = {};
  if (mode !== 'history') {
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
    if (form.withFiscal) {
      const { rfc, legalName, taxRegime, cfdiUse, postalCode } = form.fiscal;
      payload.fiscal = {
        rfc: rfc.trim().toUpperCase(),
        legalName: legalName.trim(),
        taxRegime: taxRegime.trim(),
        cfdiUse: cfdiUse.trim().toUpperCase(),
        postalCode: postalCode.trim(),
      };
    } else if (editing && current?.fiscal) {
      payload.fiscal = null;
    }
    if (form.acceptPrivacy) payload.acceptPrivacy = true;
    if (form.signature) {
      payload.consent = {
        text: t('patients.form.consentText', { optica }),
        signature: form.signature.path,
        signatureWidth: form.signature.width,
        signatureHeight: form.signature.height,
        signedBy: trimmed(form.signedBy),
      };
    }
    if (allowDuplicate) payload.allowDuplicate = true;
  }
  if (mode !== 'data') {
    const { history } = form;
    const screenHours = Number(history.screenHours.replace(',', '.'));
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
      ...(history.screenHours.trim() === '' || Number.isNaN(screenHours) ? {} : { screenHours }),
    };
  }
  return payload;
}
