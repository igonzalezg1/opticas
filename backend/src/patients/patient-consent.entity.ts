import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { Patient } from './patient.entity';

/** Consentimiento del aviso de privacidad, firmado por el paciente en el equipo de la óptica. */
@Entity('patient_consents')
@Index(['patientId', 'signedAt'])
export class PatientConsent {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  opticaId: number;

  @Column()
  patientId: number;

  @ManyToOne(() => Patient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient;

  /** El texto tal como lo leyó el paciente al firmar. */
  @Column({ type: 'text' })
  text: string;

  /** Trazo de la firma (atributo `d` de un `<path>` SVG) sobre un lienzo de este tamaño. */
  @Column({ type: 'text' })
  signature: string;

  @Column({ type: 'smallint' })
  signatureWidth: number;

  @Column({ type: 'smallint' })
  signatureHeight: number;

  /** Quien firma cuando no es el paciente: su padre, madre o tutor. */
  @Column({ type: 'varchar', length: 120, nullable: true })
  signedBy: string | null;

  /** Quién del personal recabó la firma. */
  @Column()
  collectedById: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'collectedById' })
  collectedBy?: User;

  @CreateDateColumn({ type: 'timestamptz' })
  signedAt: Date;
}
