import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { MoneyColumn } from '../common/columns';

/**
 * Un turno de caja en una sucursal: se abre con un fondo, recibe los pagos y al cerrarse (corte)
 * compara el efectivo contado contra el esperado. Solo puede haber una abierta por sucursal.
 */
@Entity('cash_sessions')
@Index(['branchId'], { unique: true, where: '"closedAt" IS NULL' })
export class CashSession {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Column({ type: 'int' })
  branchId: number;

  @Column({ type: 'int' })
  openedByUserId: number;

  @CreateDateColumn({ type: 'timestamptz' })
  openedAt: Date;

  /** Fondo con el que abre la caja. */
  @MoneyColumn()
  openingAmount: number;

  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  closedByUserId: number | null;

  /** Efectivo que debería haber: fondo + pagos en efectivo + entradas − salidas. */
  @MoneyColumn({ nullable: true, default: null })
  expectedAmount: number | null;

  /** Efectivo que se contó al cerrar. */
  @MoneyColumn({ nullable: true, default: null })
  countedAmount: number | null;

  /** `countedAmount − expectedAmount`: negativo es faltante. */
  @MoneyColumn({ nullable: true, default: null })
  difference: number | null;

  @Column({ type: 'varchar', nullable: true })
  notes: string | null;
}

export const CASH_MOVEMENT_TYPES = ['in', 'out'] as const;
export type CashMovementType = (typeof CASH_MOVEMENT_TYPES)[number];

/** Entrada o salida de efectivo que no es un pago de venta: cambio, gastos, retiros. */
@Entity('cash_movements')
export class CashMovement {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  cashSessionId: number;

  @ManyToOne(() => CashSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'cashSessionId' })
  session?: CashSession;

  @Column({ type: 'varchar', length: 4 })
  type: CashMovementType;

  @MoneyColumn()
  amount: number;

  @Column()
  reason: string;

  @Column({ type: 'int' })
  userId: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
