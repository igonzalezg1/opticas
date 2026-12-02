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

export enum AccountCodePurpose {
  /** "¿Olvidaste tu contraseña?". */
  Reset = 'reset',
  /** Alta hecha por un administrador: la persona elige su contraseña con el código. */
  Invite = 'invite',
  /** Registro propio: confirma que el correo es suyo. */
  Verify = 'verify',
}

/**
 * Código de 6 dígitos que llega por correo para poner una contraseña nueva. Solo se guarda
 * su HMAC; vence, admite pocos intentos y sirve una sola vez.
 */
@Entity('account_codes')
@Index(['userId', 'createdAt'])
export class AccountCode {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ type: 'varchar' })
  purpose: AccountCodePurpose;

  @Column({ type: 'varchar' })
  codeHash: string;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  /** Cuándo se usó o se invalidó (al pedir otro). */
  @Column({ type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
