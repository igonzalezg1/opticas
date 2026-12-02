import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Patient } from '../patients/patient.entity';

export const APPOINTMENT_TYPES = [
  'exam',
  'pickup',
  'adjustment',
  'contact_lens',
  'other',
] as const;
/** Examen de la vista, recoger lentes, ajuste, adaptación de lentes de contacto u otro. */
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number];

export const APPOINTMENT_STATUSES = [
  'scheduled',
  'confirmed',
  'arrived',
  'done',
  'cancelled',
  'no_show',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

@Entity('appointments')
@Index(['branchId', 'startsAt'])
export class Appointment {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Column({ type: 'int' })
  branchId: number;

  @Column({ type: 'int', nullable: true })
  patientId: number | null;

  @ManyToOne(() => Patient, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient | null;

  /** Para citas de alguien que aún no es paciente. */
  @Column({ type: 'varchar', nullable: true })
  customerName: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  customerPhone: string | null;

  /** Optometrista asignado; `null` = cualquiera. */
  @Column({ type: 'int', nullable: true })
  optometristId: number | null;

  /** En UTC; se muestran en la zona horaria de la sucursal. */
  @Column({ type: 'timestamptz' })
  startsAt: Date;

  @Column({ type: 'timestamptz' })
  endsAt: Date;

  @Column({ type: 'varchar', length: 14, default: 'exam' })
  type: AppointmentType;

  @Column({ type: 'varchar', length: 12, default: 'scheduled' })
  status: AppointmentStatus;

  @Column({ type: 'varchar', nullable: true })
  notes: string | null;

  /** Si la cita salió de un apartado del portal. */
  @Index()
  @Column({ type: 'int', nullable: true })
  reservationId: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  reminderSentAt: Date | null;

  @Column({ type: 'int', nullable: true })
  createdByUserId: number | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
