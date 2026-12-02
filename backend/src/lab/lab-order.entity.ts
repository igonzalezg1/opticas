import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { LensDetail, Prescription } from '../exams/prescription';
import { Patient } from '../patients/patient.entity';
import { Sale } from '../sales/sale.entity';

export const LAB_ORDER_STATUSES = [
  'ordered',
  'in_lab',
  'beveling',
  'ready',
  'delivered',
  'cancelled',
] as const;
/** Pedido → en laboratorio → biselado → listo → entregado. */
export type LabOrderStatus = (typeof LAB_ORDER_STATUSES)[number];

export interface LabOrderEvent {
  status: LabOrderStatus;
  at: string;
  userId: number | null;
  note?: string | null;
}

/** El trabajo que se manda a hacer: las micas de una venta con su receta. */
@Entity('lab_orders')
export class LabOrder {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Index()
  @Column({ type: 'int' })
  branchId: number;

  /** Folio por sucursal: `L-000087`. */
  @Column()
  folio: string;

  @Index()
  @Column({ type: 'int' })
  saleId: number;

  @ManyToOne(() => Sale, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'saleId' })
  sale?: Sale;

  @Column({ type: 'int', nullable: true })
  patientId: number | null;

  @ManyToOne(() => Patient, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient | null;

  @Index()
  @Column({ type: 'varchar', length: 12, default: 'ordered' })
  status: LabOrderStatus;

  /** Laboratorio externo o `Taller propio`. */
  @Column({ type: 'varchar', nullable: true })
  labName: string | null;

  @Column({ type: 'jsonb' })
  prescription: Prescription;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  lensDetail: LensDetail;

  /** Armazón donde se montan las micas (del catálogo o el que trajo el paciente). */
  @Column({ type: 'varchar', nullable: true })
  frameDescription: string | null;

  /** Fecha prometida de entrega; pasada sin entregar, el trabajo sale como atrasado. */
  @Column({ type: 'date', nullable: true })
  promisedOn: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /** Cada cambio de estado, en orden. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  history: LabOrderEvent[];

  /** Cuándo se le avisó al paciente que su trabajo está listo. */
  @Column({ type: 'timestamptz', nullable: true })
  notifiedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
