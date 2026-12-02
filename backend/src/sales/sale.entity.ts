import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { MoneyColumn } from '../common/columns';
import { StoredFile } from '../files/stored-file.entity';
import type { LensDetail, Prescription } from '../exams/prescription';
import type { ProductKind } from '../inventory/product.entity';
import { Patient } from '../patients/patient.entity';

export const SALE_STATUSES = ['quote', 'open', 'paid', 'cancelled'] as const;
/**
 * `quote` cotización (no mueve existencias ni caja) · `open` venta con saldo pendiente
 * (anticipo, apartado de mostrador, abonos) · `paid` liquidada · `cancelled` cancelada.
 */
export type SaleStatus = (typeof SALE_STATUSES)[number];

export const PAYMENT_METHODS = [
  'cash',
  'card',
  'transfer',
  'msi',
  'other',
] as const;
/** Efectivo, tarjeta, transferencia, meses sin intereses u otro. Se registran; no hay pasarela. */
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

@Entity('sales')
@Index(['opticaId', 'createdAt'])
export class Sale {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Index()
  @Column({ type: 'int' })
  branchId: number;

  /** Folio por sucursal: `C-000012` cotización, `V-000345` venta. */
  @Column()
  folio: string;

  @Index()
  @Column({ type: 'int', nullable: true })
  patientId: number | null;

  @ManyToOne(() => Patient, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient | null;

  /** Quien vendió; base de las comisiones. */
  @Column({ type: 'int' })
  sellerId: number;

  @Column({ type: 'varchar', length: 10, default: 'open' })
  status: SaleStatus;

  /** Importes con IVA incluido. `total = suma de partidas − discount`. */
  @MoneyColumn()
  discount: number;

  @MoneyColumn()
  total: number;

  /** Suma de pagos vigentes. `total − paid` es el saldo. */
  @MoneyColumn()
  paid: number;

  /** El examen del que salió la receta. */
  @Column({ type: 'int', nullable: true })
  examId: number | null;

  /** Copia de la receta al vender: no cambia aunque el examen se corrija después. */
  @Column({ type: 'jsonb', nullable: true })
  prescription: Prescription | null;

  /** Foto o PDF de la receta firmada; obligatoria cuando la receta se capturó a mano. */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  prescriptionFileId: string | null;

  @ManyToOne(() => StoredFile, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'prescriptionFileId' })
  prescriptionFile?: StoredFile | null;

  /** Si la venta nació de un apartado del portal. */
  @Column({ type: 'int', nullable: true })
  reservationId: number | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  deliveredAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  cancelReason: string | null;

  @OneToMany(() => SaleItem, (item) => item.sale, { cascade: true })
  items?: SaleItem[];

  @OneToMany(() => Payment, (payment) => payment.sale)
  payments?: Payment[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

@Entity('sale_items')
export class SaleItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  saleId: number;

  @ManyToOne(() => Sale, (sale) => sale.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'saleId' })
  sale?: Sale;

  /** `null` para una partida libre (p. ej. una mica sobre pedido que no está en catálogo). */
  @Column({ type: 'int', nullable: true })
  productId: number | null;

  @Column({ type: 'varchar', length: 20 })
  kind: ProductKind;

  @Column()
  description: string;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @MoneyColumn()
  unitPrice: number;

  @MoneyColumn()
  discount: number;

  /** `quantity × unitPrice − discount`. */
  @MoneyColumn()
  total: number;

  /** Para micas: diseño, material y tratamientos. */
  @Column({ type: 'jsonb', nullable: true })
  lensDetail: LensDetail | null;

  /** Meses de garantía desde la entrega; genera el seguimiento de garantía. */
  @Column({ type: 'int', nullable: true })
  warrantyMonths: number | null;
}

/** Un pago recibido en mostrador. Se anula (`voidedAt`), no se borra. */
@Entity('payments')
export class Payment {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Index()
  @Column({ type: 'int' })
  branchId: number;

  @Index()
  @Column({ type: 'int' })
  saleId: number;

  @ManyToOne(() => Sale, (sale) => sale.payments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'saleId' })
  sale?: Sale;

  /** La caja abierta que lo recibió. */
  @Index()
  @Column({ type: 'int', nullable: true })
  cashSessionId: number | null;

  @Column({ type: 'varchar', length: 10 })
  method: PaymentMethod;

  @MoneyColumn()
  amount: number;

  /** Autorización de la terminal, referencia de la transferencia… */
  @Column({ type: 'varchar', nullable: true })
  reference: string | null;

  @Column({ type: 'int' })
  receivedByUserId: number;

  @Column({ type: 'timestamptz', nullable: true })
  voidedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
