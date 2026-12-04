import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PATIENT_SOURCES = [
  'walk_in',
  'portal',
  'referral',
  'campaign',
  'other',
] as const;
export type PatientSource = (typeof PATIENT_SOURCES)[number];

export const PATIENT_GENDERS = ['female', 'male', 'other'] as const;
export type PatientGender = (typeof PATIENT_GENDERS)[number];

/** Antecedentes que el optometrista revisa antes del examen. */
export interface PatientHistory {
  diabetes?: boolean;
  hypertension?: boolean;
  glaucoma?: boolean;
  cataracts?: boolean;
  /** Antecedentes familiares de glaucoma, diabetes, etc. */
  familyHistory?: string;
  allergies?: string;
  medications?: string;
  eyeSurgeries?: string;
  usesGlasses?: boolean;
  usesContactLenses?: boolean;
  /** Horas al día frente a pantallas. */
  screenHours?: number;
  notes?: string;
}

/** Datos para facturarle (CFDI 4.0). */
export interface FiscalData {
  rfc: string;
  legalName: string;
  /** Clave del régimen fiscal del SAT, p. ej. `605`. */
  taxRegime: string;
  /** Clave de uso del CFDI, p. ej. `D01` (honorarios médicos y gastos hospitalarios). */
  cfdiUse: string;
  postalCode: string;
}

/**
 * Cliente de la óptica: paciente con expediente o prospecto que llegó del portal
 * (`isProspect`) y todavía no compra ni se examina. Datos personales sensibles (LFPDPPP).
 */
@Entity('patients')
@Index(['opticaId', 'phone'])
export class Patient {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  /** Sucursal donde se dio de alta. */
  @Column({ type: 'int', nullable: true })
  branchId: number | null;

  @Column()
  firstName: string;

  @Column({ default: '' })
  lastName: string;

  /** 10 dígitos. */
  @Column({ type: 'varchar', length: 10, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', nullable: true })
  email: string | null;

  @Column({ type: 'date', nullable: true })
  birthDate: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  gender: PatientGender | null;

  @Column({ type: 'varchar', nullable: true })
  occupation: string | null;

  @Column({ type: 'varchar', nullable: true })
  street: string | null;

  @Column({ type: 'varchar', nullable: true })
  neighborhood: string | null;

  @Column({ type: 'varchar', nullable: true })
  city: string | null;

  @Column({ type: 'varchar', length: 3, nullable: true })
  state: string | null;

  @Column({ type: 'varchar', length: 5, nullable: true })
  postalCode: string | null;

  @Column({ type: 'varchar', length: 12, default: 'walk_in' })
  source: PatientSource;

  /** Llegó del portal y aún no tiene venta ni examen. */
  @Column({ default: false })
  isProspect: boolean;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  history: PatientHistory;

  @Column({ type: 'jsonb', nullable: true })
  fiscal: FiscalData | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /** Cuándo aceptó el aviso de privacidad. */
  @Column({ type: 'timestamptz', nullable: true })
  privacyAcceptedAt: Date | null;

  /** Cuándo firmó el aviso en el sistema; la firma está en `patient_consents`. */
  @Column({ type: 'timestamptz', nullable: true })
  privacySignedAt: Date | null;

  /** Acepta recibir recordatorios y promociones por WhatsApp o correo. */
  @Column({ default: true })
  marketingConsent: boolean;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

export const patientFullName = (
  patient: Pick<Patient, 'firstName' | 'lastName'>,
) => `${patient.firstName} ${patient.lastName}`.trim();
