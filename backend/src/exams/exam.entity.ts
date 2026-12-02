import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Patient } from '../patients/patient.entity';
import type {
  ContactLensRx,
  Keratometry,
  Prescription,
  VisualAcuity,
} from './prescription';

/** Examen de la vista. Su `prescription` es la receta que se imprime y viaja a la venta. */
@Entity('exams')
export class Exam {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Column({ type: 'int' })
  branchId: number;

  @Index()
  @Column({ type: 'int' })
  patientId: number;

  @ManyToOne(() => Patient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient;

  /** Quien hizo el examen. */
  @Column({ type: 'int' })
  optometristId: number;

  @Column({ type: 'timestamptz' })
  examinedAt: Date;

  /** Motivo de consulta. */
  @Column({ type: 'varchar', nullable: true })
  reason: string | null;

  /** La graduación que traía en sus lentes anteriores. */
  @Column({ type: 'jsonb', nullable: true })
  previousPrescription: Prescription | null;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  acuity: VisualAcuity;

  /** Graduación final recetada. */
  @Column({ type: 'jsonb' })
  prescription: Prescription;

  @Column({ type: 'jsonb', nullable: true })
  keratometry: Keratometry | null;

  /** Presión intraocular en mmHg. */
  @Column({ type: 'numeric', precision: 4, scale: 1, nullable: true })
  iopRight: string | null;

  @Column({ type: 'numeric', precision: 4, scale: 1, nullable: true })
  iopLeft: string | null;

  @Column({ type: 'jsonb', nullable: true })
  contactLens: ContactLensRx | null;

  @Column({ type: 'text', nullable: true })
  diagnosis: string | null;

  /** Qué lente y tratamientos se recomiendan. */
  @Column({ type: 'text', nullable: true })
  recommendation: string | null;

  /** Cuándo le toca su siguiente revisión; genera el seguimiento de «revisión anual». */
  @Column({ type: 'date', nullable: true })
  nextExamOn: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
