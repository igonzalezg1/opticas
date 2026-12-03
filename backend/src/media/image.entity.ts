import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { TryOnCutoutMeta } from './try-on-photo';

export const IMAGE_KINDS = ['photo', 'tryon_front', 'tryon_side'] as const;
/** Foto normal o recorte del probador virtual (de frente o de perfil). */
export type ImageKind = (typeof IMAGE_KINDS)[number];

/** Foto de un producto o logo de una óptica, ya convertida a WebP. Se sirve en `/api/media/:id`. */
@Entity('images')
export class Image {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'int' })
  opticaId: number;

  @Column({ type: 'bytea', select: false })
  data: Buffer;

  @Column({ type: 'int' })
  width: number;

  @Column({ type: 'int' })
  height: number;

  @Column({ type: 'varchar', length: 20, default: 'photo' })
  kind: ImageKind;

  /** Solo en los recortes del probador: lo que se midió al prepararlos. */
  @Column({ type: 'jsonb', nullable: true })
  meta: TryOnCutoutMeta | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
