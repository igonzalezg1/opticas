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
import { Branch } from '../branches/branch.entity';
import { Product } from '../inventory/product.entity';
import { User } from '../users/user.entity';

export const RESERVATION_STATUSES = [
  'pending',
  'confirmed',
  'rejected',
  'cancelled',
  'expired',
  'fulfilled',
] as const;
/**
 * `pending` espera a la óptica · `confirmed` la óptica lo aceptó · `rejected` la óptica lo
 * rechazó · `cancelled` lo canceló la persona · `expired` venció sin recogerse · `fulfilled`
 * se convirtió en venta. Solo `pending` y `confirmed` tienen la pieza apartada.
 */
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const ACTIVE_RESERVATION_STATUSES: ReservationStatus[] = [
  'pending',
  'confirmed',
];

/**
 * Apartado que un cliente con cuenta hace desde el portal: un pedido sin pago. Reserva la pieza en la sucursal
 * hasta `expiresAt`; al llegar la persona se convierte en venta (`saleId`).
 */
@Entity('reservations')
export class Reservation {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Column({ type: 'int' })
  branchId: number;

  @ManyToOne(() => Branch, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'branchId' })
  branch?: Branch;

  @Column({ type: 'int' })
  productId: number;

  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'productId' })
  product?: Product;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  /** Folio que ve la persona y dicta en mostrador, p. ej. `AP-7K2M9Q`. */
  @Column({ unique: true })
  code: string;

  /** Precio del producto al momento de apartar. */
  @MoneyColumn()
  price: number;

  /** La cuenta de cliente que apartó; `null` si la cuenta se borró. */
  @Index()
  @Column({ type: 'int', nullable: true })
  customerUserId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'customerUserId' })
  customerUser?: User | null;

  /** Nombre, teléfono y correo son copia de la cuenta al momento de apartar. */
  @Column()
  customerName: string;

  /** 10 dígitos. */
  @Index()
  @Column({ type: 'varchar', length: 10 })
  customerPhone: string;

  @Column({ type: 'varchar', nullable: true })
  customerEmail: string | null;

  @Column({ type: 'varchar', nullable: true })
  note: string | null;

  @Index()
  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: ReservationStatus;

  @Index()
  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  confirmedAt: Date | null;

  /** Cuándo dejó de estar activo (rechazo, cancelación, vencimiento o venta). */
  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  resolvedByUserId: number | null;

  @Column({ type: 'varchar', nullable: true })
  rejectReason: string | null;

  /** El prospecto que se creó (o encontró) en los pacientes de la óptica. */
  @Column({ type: 'int', nullable: true })
  patientId: number | null;

  @Column({ type: 'int', nullable: true })
  saleId: number | null;

  /** Cuándo se le avisó a quien apartó que le quedan pocas horas; solo se avisa una vez. */
  @Column({ type: 'timestamptz', nullable: true })
  expiryNoticeAt: Date | null;

  /** Aceptó el aviso de privacidad al apartar. */
  @Column({ type: 'timestamptz' })
  privacyAcceptedAt: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
