import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';

/**
 * Un teléfono con Face ID / huella vinculado a una cuenta. La app guarda el token en el
 * llavero protegido con biometría y lo canjea por una sesión; aquí solo queda su SHA-256.
 */
@Entity('device_credentials')
export class DeviceCredential {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ unique: true })
  tokenHash: string;

  /** Para que la persona reconozca el dispositivo, p. ej. "iPhone de Ana". */
  @Column()
  deviceName: string;

  /**
   * `sessionVersion` de la cuenta al vincular: si después cambia la contraseña o se cierran
   * todas las sesiones, el vínculo deja de servir.
   */
  @Column({ type: 'int' })
  sessionVersion: number;

  @Column({ type: 'timestamptz', nullable: true })
  lastUsedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
