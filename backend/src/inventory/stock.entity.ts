import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Branch } from '../branches/branch.entity';
import { Product } from './product.entity';

/**
 * Existencia de un producto en una sucursal. Lo disponible para vender o apartar es
 * `quantity - reserved`. Solo `StockService` la modifica.
 */
@Entity('stock')
@Unique(['branchId', 'productId'])
export class Stock {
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

  @Index()
  @Column({ type: 'int' })
  productId: number;

  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'productId' })
  product?: Product;

  /** Piezas físicas en la sucursal. */
  @Column({ type: 'int', default: 0 })
  quantity: number;

  /** Piezas apartadas desde el portal que aún no se venden ni se liberan. */
  @Column({ type: 'int', default: 0 })
  reserved: number;

  /** Por debajo de esto el producto sale en «por resurtir». */
  @Column({ type: 'int', default: 0 })
  minQuantity: number;
}

export const STOCK_MOVEMENT_TYPES = [
  'in',
  'out',
  'adjust',
  'transfer_in',
  'transfer_out',
  'sale',
  'return',
  'reserve',
  'release',
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

/** Bitácora de cada cambio en existencias: quién, cuánto y por qué. */
@Entity('stock_movements')
export class StockMovement {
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
  productId: number;

  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'productId' })
  product?: Product;

  @Column({ type: 'varchar', length: 20 })
  type: StockMovementType;

  /** Con signo: positivo entra, negativo sale. En `reserve`/`release` es lo que cambió `reserved`. */
  @Column({ type: 'int' })
  quantity: number;

  @Column({ type: 'varchar', nullable: true })
  note: string | null;

  /** Qué lo originó: `sale`, `reservation`, `transfer`… y su id. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  refType: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  refId: string | null;

  @Column({ type: 'int', nullable: true })
  userId: number | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
