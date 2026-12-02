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
import type { FiscalData } from '../patients/patient.entity';
import { Sale } from '../sales/sale.entity';

export const INVOICE_STATUSES = ['stamped', 'cancelled'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/**
 * Factura CFDI 4.0 de una venta. Mientras no hay PAC contratado el timbrado es simulado
 * (`simulated`): el folio fiscal no es válido ante el SAT.
 */
@Entity('invoices')
export class Invoice {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Column({ type: 'int' })
  branchId: number;

  @Index()
  @Column({ type: 'int' })
  saleId: number;

  @ManyToOne(() => Sale, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'saleId' })
  sale?: Sale;

  @Column({ type: 'varchar', length: 10, default: 'stamped' })
  status: InvoiceStatus;

  @Column({ type: 'varchar', length: 10, default: 'F' })
  series: string;

  /** Consecutivo por óptica dentro de la serie. */
  @Column()
  folio: string;

  /** Folio fiscal (UUID del timbre). */
  @Column({ type: 'uuid' })
  uuid: string;

  /** Datos del emisor al timbrar. */
  @Column({ type: 'jsonb' })
  issuer: FiscalData;

  @Column({ type: 'jsonb' })
  receiver: FiscalData;

  /** Forma de pago del SAT: `01` efectivo, `03` transferencia, `04` tarjeta de crédito, `28` débito. */
  @Column({ type: 'varchar', length: 2, default: '01' })
  paymentForm: string;

  /** `PUE` en una sola exhibición o `PPD` en parcialidades. */
  @Column({ type: 'varchar', length: 3, default: 'PUE' })
  paymentMethod: string;

  @MoneyColumn()
  subtotal: number;

  @MoneyColumn()
  tax: number;

  @MoneyColumn()
  total: number;

  @Column({ default: true })
  simulated: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  stampedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  cancelReason: string | null;
}
