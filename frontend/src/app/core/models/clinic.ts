import { FiscalData } from './models';

/** Día del calendario de la sucursal, "AAAA-MM-DD". */
export type Day = string;

export type PatientGender = 'female' | 'male' | 'other';
export type PatientSource = 'walk_in' | 'portal' | 'referral' | 'campaign' | 'other';

export interface PatientHistory {
  diabetes?: boolean;
  hypertension?: boolean;
  glaucoma?: boolean;
  cataracts?: boolean;
  familyHistory?: string;
  allergies?: string;
  medications?: string;
  eyeSurgeries?: string;
  usesGlasses?: boolean;
  usesContactLenses?: boolean;
  screenHours?: number;
  notes?: string;
}

export interface Patient {
  id: number;
  opticaId: number;
  branchId: number | null;
  firstName: string;
  lastName: string;
  fullName: string;
  age: number | null;
  phone: string | null;
  email: string | null;
  birthDate: Day | null;
  gender: PatientGender | null;
  occupation: string | null;
  street: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  source: PatientSource;
  isProspect: boolean;
  history: PatientHistory;
  fiscal: FiscalData | null;
  notes: string | null;
  privacyAcceptedAt: string | null;
  /** Cuándo firmó el aviso en el sistema; `null` si solo se marcó como aceptado. */
  privacySignedAt: string | null;
  marketingConsent: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Firma dibujada en pantalla: el atributo `d` de un `<path>` SVG y el tamaño de su lienzo. */
export interface Signature {
  path: string;
  width: number;
  height: number;
}

export interface PatientConsentPayload {
  text: string;
  signature: string;
  signatureWidth: number;
  signatureHeight: number;
  signedBy?: string;
}

export interface PatientConsent {
  id: number;
  text: string;
  signature: string;
  signatureWidth: number;
  signatureHeight: number;
  /** Quien firmó cuando no fue el paciente: su padre, madre o tutor. */
  signedBy: string | null;
  signedAt: string;
}

export interface PatientPayload {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  birthDate?: Day;
  gender?: PatientGender;
  occupation?: string;
  street?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  source?: PatientSource;
  history?: PatientHistory;
  fiscal?: FiscalData | null;
  notes?: string;
  marketingConsent?: boolean;
  acceptPrivacy?: boolean;
  consent?: PatientConsentPayload;
  allowDuplicate?: boolean;
  branchId?: number;
}

export interface PatientListQuery {
  q?: string;
  prospects?: boolean;
  page?: number;
  limit?: number;
}

export interface EyeRx {
  sphere: number | null;
  cylinder: number | null;
  axis: number | null;
  add: number | null;
  prism: number | null;
  prismBase: string | null;
  acuity: string | null;
}

export interface Prescription {
  od: EyeRx;
  os: EyeRx;
  pdFar: number | null;
  pdNear: number | null;
  pdRight: number | null;
  pdLeft: number | null;
  fittingHeight: number | null;
}

export interface PatientDetail extends Patient {
  summary: {
    age: number | null;
    lastExam: { id: number; examinedAt: string; prescription: Prescription } | null;
    pendingBalance: number;
    salesCount: number;
    pendingFollowUps: number;
    activeReservations: number;
    nextAppointment: {
      id: number;
      branchId: number;
      startsAt: string;
      type: AppointmentType;
      status: AppointmentStatus;
    } | null;
  };
}

export type TimelineType = 'exam' | 'sale' | 'lab_order' | 'reservation' | 'appointment';

export interface TimelineItem {
  type: TimelineType;
  id: number;
  at: string;
  title: string;
  detail: string;
}

export interface VisualAcuity {
  odUncorrected?: string | null;
  osUncorrected?: string | null;
  odCorrected?: string | null;
  osCorrected?: string | null;
  bothCorrected?: string | null;
  near?: string | null;
}

export interface Keratometry {
  odK1?: number | null;
  odK2?: number | null;
  odAxis?: number | null;
  osK1?: number | null;
  osK2?: number | null;
  osAxis?: number | null;
}

export interface ContactLensEye {
  brand?: string | null;
  power: number | null;
  cylinder?: number | null;
  axis?: number | null;
  add?: number | null;
  baseCurve?: number | null;
  diameter?: number | null;
}

export interface ContactLensRx {
  od: ContactLensEye;
  os: ContactLensEye;
  replacement?: string | null;
  notes?: string | null;
}

export interface Exam {
  id: number;
  patientId: number;
  branchId: number;
  optometrist: { id: number; name: string | null };
  examinedAt: string;
  reason: string | null;
  previousPrescription: Prescription | null;
  acuity: VisualAcuity;
  prescription: Prescription;
  keratometry: Keratometry | null;
  iopRight: number | null;
  iopLeft: number | null;
  contactLens: ContactLensRx | null;
  diagnosis: string | null;
  recommendation: string | null;
  nextExamOn: Day | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExamPayload {
  patientId?: number;
  branchId?: number;
  examinedAt?: string;
  optometristId?: number;
  reason?: string;
  previousPrescription?: Prescription;
  acuity?: VisualAcuity;
  prescription?: Prescription;
  keratometry?: Keratometry;
  iopRight?: number | null;
  iopLeft?: number | null;
  contactLens?: ContactLensRx;
  diagnosis?: string;
  recommendation?: string;
  nextExamOn?: Day | null;
  notes?: string;
}

export interface ExamPrint {
  optica: { name: string; logo: { id: string; url: string } | null; phone: string | null };
  branch: {
    name: string;
    street: string | null;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    phone: string | null;
    timezone: string;
  };
  patient: { id: number; fullName: string; age: number | null };
  optometrist: { name: string } | null;
  examinedAt: string;
  prescription: Prescription;
  recommendation: string | null;
  nextExamOn: Day | null;
}

export type AppointmentType = 'exam' | 'pickup' | 'adjustment' | 'contact_lens' | 'other';
export type AppointmentStatus =
  'scheduled' | 'confirmed' | 'arrived' | 'done' | 'cancelled' | 'no_show';

export interface Appointment {
  id: number;
  branchId: number;
  patient: { id: number; fullName: string; phone: string | null } | null;
  customerName: string | null;
  customerPhone: string | null;
  optometrist: { id: number; name: string | null } | null;
  startsAt: string;
  endsAt: string;
  type: AppointmentType;
  status: AppointmentStatus;
  notes: string | null;
  reservationId: number | null;
  reminderSentAt: string | null;
  createdAt: string;
}

export interface AppointmentList {
  branchId: number;
  timezone: string;
  from: Day;
  to: Day;
  items: Appointment[];
}

export interface AppointmentQuery {
  branchId?: number;
  from?: Day;
  to?: Day;
  optometristId?: number;
  status?: AppointmentStatus;
}

export interface AppointmentPayload {
  startsAt: string;
  patientId?: number;
  customerName?: string;
  customerPhone?: string;
  branchId?: number;
  optometristId?: number;
  durationMinutes?: number;
  type?: AppointmentType;
  notes?: string;
  reservationId?: number;
  force?: boolean;
}

export interface AppointmentChanges {
  startsAt?: string;
  durationMinutes?: number;
  type?: AppointmentType;
  notes?: string;
  optometristId?: number | null;
  force?: boolean;
}

export interface AvailabilityQuery {
  date: Day;
  branchId?: number;
  optometristId?: number;
  durationMinutes?: number;
}

export interface Availability {
  branchId: number;
  timezone: string;
  date: Day;
  durationMinutes: number;
  /** La sucursal no atiende ese día. */
  closed: boolean;
  slots: { startsAt: string; time: string }[];
}

export interface ReminderResult {
  sent: boolean;
  reminderSentAt: string | null;
  body: string;
  whatsappLink: string | null;
}

export type FollowUpType =
  | 'annual_exam'
  | 'contact_lens_refill'
  | 'warranty'
  | 'portal_lead'
  | 'reservation'
  | 'pickup'
  | 'custom';
export type FollowUpStatus = 'pending' | 'done' | 'dismissed';
export type FollowUpDue = 'today' | 'overdue' | 'upcoming' | 'all';

export interface FollowUp {
  id: number;
  type: FollowUpType;
  status: FollowUpStatus;
  dueOn: Day;
  note: string | null;
  result: string | null;
  refType: string | null;
  refId: number | null;
  branchId: number | null;
  doneAt: string | null;
  createdAt: string;
  patient: { id: number; fullName: string; phone: string | null; marketingConsent: boolean } | null;
  whatsapp: { body: string; link: string } | null;
}

export interface FollowUpQuery {
  status?: FollowUpStatus | 'all';
  type?: FollowUpType;
  due?: FollowUpDue;
  branchId?: number;
  patientId?: number;
  page?: number;
  limit?: number;
}

export interface Birthday {
  date: Day;
  daysUntil: number;
  turns: number;
  patient: {
    id: number;
    fullName: string;
    phone: string | null;
    birthDate: Day;
    marketingConsent: boolean;
  };
  whatsapp: { body: string; link: string } | null;
}

export interface CrmSummary {
  followUpsToday: number;
  overdue: number;
  birthdaysThisWeek: number;
  uncontactedProspects: number;
}

export interface Dashboard {
  date: Day;
  timezone: string;
  branch: { id: number; name: string };
  appointments: {
    count: number;
    items: {
      id: number;
      startsAt: string;
      endsAt: string;
      type: AppointmentType;
      status: AppointmentStatus;
      patientName: string | null;
    }[];
  };
  sales: { count: number; collected: number | null };
  reservationsToConfirm: number;
  lab: { ready: number; overdue: number };
  followUps: { today: number; overdue: number };
  restock: {
    count: number;
    items: { productId: number; name: string; available: number; minQuantity: number }[];
  };
  cash: { open: boolean; openedAt: string | null };
}
