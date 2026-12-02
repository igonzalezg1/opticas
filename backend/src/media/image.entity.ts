import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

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

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
