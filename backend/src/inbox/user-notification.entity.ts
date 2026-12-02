import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';

/** Una fila por destinatario: lo que muestra la campanita. */
@Entity('user_notifications')
@Index(['userId', 'readAt', 'createdAt'])
@Index(['userId', 'dedupeKey'], {
  unique: true,
  where: '"readAt" IS NULL AND "dedupeKey" IS NOT NULL',
})
export class UserNotification {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  userId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ type: 'int', nullable: true })
  opticaId: number | null;

  @Column({ type: 'varchar', length: 40 })
  type: string;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'varchar', length: 500 })
  body: string;

  /** A qué pantalla lleva: `reservation`, `appointment`, `lead`, `sale`, `lab_order`, `product`, `optica`… */
  @Column({ type: 'varchar', length: 20, nullable: true })
  refType: string | null;

  @Column({ type: 'int', nullable: true })
  refId: number | null;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, unknown> | null;

  /** Mientras siga sin leer, una segunda notificación con la misma clave reemplaza a la primera. */
  @Column({ type: 'varchar', length: 80, nullable: true })
  dedupeKey: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  readAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
