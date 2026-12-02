import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const LEAD_STATUSES = ['new', 'contacted', 'closed'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Alguien que dejó sus datos en el portal para que la óptica lo contacte, sin apartar. */
@Entity('leads')
export class Lead {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Column({ type: 'int', nullable: true })
  branchId: number | null;

  /** El producto por el que preguntó, si venía de uno. */
  @Column({ type: 'int', nullable: true })
  productId: number | null;

  @Column()
  name: string;

  @Column({ type: 'varchar', length: 10 })
  phone: string;

  @Column({ type: 'varchar', nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  message: string | null;

  @Column({ type: 'varchar', length: 12, default: 'new' })
  status: LeadStatus;

  @Column({ type: 'int', nullable: true })
  patientId: number | null;

  @Column({ type: 'timestamptz' })
  privacyAcceptedAt: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
