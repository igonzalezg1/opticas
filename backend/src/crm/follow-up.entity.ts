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

export const FOLLOW_UP_TYPES = [
  'annual_exam',
  'contact_lens_refill',
  'warranty',
  'portal_lead',
  'reservation',
  'pickup',
  'custom',
] as const;
/**
 * Revisión anual, reposición de lentes de contacto, garantía por vencer, prospecto del portal,
 * apartado sin recoger, trabajo listo sin recoger u otro. Los cumpleaños no se guardan: se
 * calculan de la fecha de nacimiento.
 */
export type FollowUpType = (typeof FOLLOW_UP_TYPES)[number];

export const FOLLOW_UP_STATUSES = ['pending', 'done', 'dismissed'] as const;
export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number];

/** Algo que la óptica debe hacer con un cliente en una fecha: a quién buscar hoy. */
@Entity('follow_ups')
@Index(['opticaId', 'status', 'dueOn'])
export class FollowUp {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  opticaId: number;

  @Column({ type: 'int', nullable: true })
  branchId: number | null;

  @Index()
  @Column({ type: 'int' })
  patientId: number;

  @ManyToOne(() => Patient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient;

  @Column({ type: 'varchar', length: 20 })
  type: FollowUpType;

  @Column({ type: 'date' })
  dueOn: string;

  @Column({ type: 'varchar', length: 10, default: 'pending' })
  status: FollowUpStatus;

  /** Por qué hay que buscarlo. */
  @Column({ type: 'varchar', nullable: true })
  note: string | null;

  /** Qué pasó al contactarlo. */
  @Column({ type: 'varchar', nullable: true })
  result: string | null;

  /** Qué lo originó (`exam`, `sale`, `lead`, `reservation`, `lab_order`) y su id. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  refType: string | null;

  @Column({ type: 'int', nullable: true })
  refId: number | null;

  @Column({ type: 'int', nullable: true })
  doneByUserId: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  doneAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
