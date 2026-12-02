import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Correo pendiente de salir. La fila se borra al enviarse (o al rendirse), así que el texto
 * —que puede llevar un código de acceso— solo vive aquí mientras el correo está en cola.
 */
@Entity('mail_jobs')
@Index(['runAt'])
export class MailJob {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 320 })
  to: string;

  @Column({ type: 'text' })
  subject: string;

  @Column({ type: 'text' })
  text: string;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  runAt: Date;

  /** Mientras no pase, otro proceso lo está enviando. */
  @Column({ type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  /** Pasada esta hora ya no sirve mandarlo (el código venció). */
  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'text', nullable: true })
  lastError: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
