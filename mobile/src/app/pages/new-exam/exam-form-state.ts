import {
  ContactLensEye,
  Exam,
  ExamPayload,
  Keratometry,
  Prescription,
  VisualAcuity,
} from '../../core/models/clinic';
import { trimmed } from '../../core/utils/clinic';
import { cleanPrescription, prescriptionHasData } from '../../core/utils/prescription';

export const REPLACEMENTS = ['daily', 'biweekly', 'monthly', 'yearly'] as const;

export interface ContactLensForm {
  brand: string;
  power: number | null;
  cylinder: number | null;
  axis: number | null;
  add: number | null;
  baseCurve: number | null;
  diameter: number | null;
}

export const emptyLens = (): ContactLensForm => ({
  brand: '',
  power: null,
  cylinder: null,
  axis: null,
  add: null,
  baseCurve: null,
  diameter: null,
});

export const emptyExamForm = () => ({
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

export type ExamFormState = ReturnType<typeof emptyExamForm>;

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

export function examFormFrom(exam: Exam): ExamFormState {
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
    (value) => value !== null
  );

export interface ExamPayloadInput {
  form: ExamFormState;
  prescription: Prescription;
  previous: Prescription;
  showPrevious: boolean;
  showKeratometry: boolean;
  showLens: boolean;
  noNextExam: boolean;
  nextExamOn: string;
}

export function examPayload(input: ExamPayloadInput): ExamPayload {
  const { form } = input;
  const payload: ExamPayload = {
    prescription: cleanPrescription(input.prescription),
    reason: form.reason.trim(),
    diagnosis: form.diagnosis.trim(),
    recommendation: form.recommendation.trim(),
    notes: form.notes.trim(),
  };
  if (input.showPrevious && prescriptionHasData(input.previous)) {
    payload.previousPrescription = cleanPrescription(input.previous);
  }
  const acuity: VisualAcuity = {};
  for (const [key, value] of Object.entries(form.acuity)) {
    const text = trimmed(value);
    if (text) acuity[key as keyof VisualAcuity] = text;
  }
  if (Object.keys(acuity).length) payload.acuity = acuity;
  if (input.showKeratometry) {
    const entries = Object.entries(form.keratometry).filter(([, value]) => value !== null);
    if (entries.length) payload.keratometry = Object.fromEntries(entries) as Keratometry;
  }
  if (form.iopRight !== null) payload.iopRight = form.iopRight;
  if (form.iopLeft !== null) payload.iopLeft = form.iopLeft;
  if (input.showLens && (lensHasData(form.lens.od) || lensHasData(form.lens.os))) {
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
  payload.nextExamOn = input.noNextExam ? null : input.nextExamOn || undefined;
  return payload;
}
