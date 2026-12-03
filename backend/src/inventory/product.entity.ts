import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { MoneyColumn } from '../common/columns';

export const PRODUCT_KINDS = [
  'frame',
  'sunglasses',
  'lens',
  'contact_lens',
  'accessory',
  'service',
] as const;
/** Armazón, lente de sol, mica, lente de contacto, accesorio o servicio (p. ej. examen). */
export type ProductKind = (typeof PRODUCT_KINDS)[number];

export const PRODUCT_GENDERS = ['women', 'men', 'unisex', 'kids'] as const;
export type ProductGender = (typeof PRODUCT_GENDERS)[number];

/** Lo que la óptica vende. El catálogo del portal son los productos con `published`. */
@Entity('products')
@Index(['opticaId', 'sku'], { unique: true, where: '"sku" IS NOT NULL' })
export class Product {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Column({ type: 'varchar', length: 20 })
  kind: ProductKind;

  @Column({ type: 'varchar', nullable: true })
  sku: string | null;

  @Index()
  @Column({ type: 'varchar', nullable: true })
  barcode: string | null;

  @Column()
  name: string;

  @Column({ type: 'varchar', nullable: true })
  brand: string | null;

  @Column({ type: 'varchar', nullable: true })
  model: string | null;

  @Column({ type: 'varchar', nullable: true })
  color: string | null;

  /** Calibre del armazón, p. ej. `52-18-140`. */
  @Column({ type: 'varchar', nullable: true })
  size: string | null;

  @Column({ type: 'varchar', nullable: true })
  material: string | null;

  /** Forma del armazón: rectangular, redondo, aviador… */
  @Column({ type: 'varchar', nullable: true })
  shape: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  gender: ProductGender | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** Precio al público, IVA incluido. */
  @MoneyColumn()
  price: number;

  /** Costo de compra; solo lo ve el dueño. */
  @MoneyColumn({ nullable: true, default: null, select: false })
  cost: number | null;

  /** `false` para lo que no se cuenta en almacén: servicios y micas sobre pedido. */
  @Column({ default: true })
  tracksStock: boolean;

  /** Visible en el portal público (requiere que la óptica también esté publicada). */
  @Column({ default: false })
  published: boolean;

  /** Fotos en orden; la primera es la portada. Ids de `images`. */
  @Column({ type: 'uuid', array: true, default: () => "'{}'" })
  imageIds: string[];

  /** Recorte de frente para el probador virtual (id de `images`); con él ya se puede probar. */
  @Column({ type: 'uuid', nullable: true })
  tryOnFrontImageId: string | null;

  /** Recorte de perfil: dibuja las varillas en el probador. */
  @Column({ type: 'uuid', nullable: true })
  tryOnSideImageId: string | null;

  /** Ancho total del frente en milímetros; sin él se estima con el calibre (`size`). */
  @Column({ type: 'int', nullable: true })
  frameWidthMm: number | null;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
