import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Optica } from '../opticas/optica.entity';

export enum UserRole {
  /** Administra la plataforma desde la consola (`/admin`). Solo con `npm run admin:create`. */
  Admin = 'admin',
  /** Dueño de la óptica: administra personal, sucursales, precios y el plan. */
  Owner = 'owner',
  /** Hace exámenes de la vista y recetas. */
  Optometrist = 'optometrist',
  /** Atiende el mostrador: cotiza, vende y da seguimiento a los apartados. */
  Seller = 'seller',
  /** Cobra, hace cortes de caja y factura. */
  Cashier = 'cashier',
  /** Trabaja las órdenes de laboratorio. */
  Lab = 'lab',
  /** Cliente final del portal: no pertenece a ninguna óptica. */
  Customer = 'customer',
}

/** Roles que se pueden dar al personal de una óptica. */
export const OPTICA_ROLES = [
  UserRole.Owner,
  UserRole.Optometrist,
  UserRole.Seller,
  UserRole.Cashier,
  UserRole.Lab,
];

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ unique: true })
  email: string;

  @Column({ type: 'varchar', select: false })
  passwordHash: string;

  /**
   * Va dentro de cada token; al subirla (p. ej. al cambiar la contraseña) todas las
   * sesiones abiertas y los Face ID vinculados dejan de servir.
   */
  @Column({ type: 'int', default: 0 })
  sessionVersion: number;

  @Column({ type: 'varchar', default: UserRole.Seller })
  role: UserRole;

  /** `null` para el administrador de la plataforma y los clientes del portal. */
  @Column({ type: 'int', nullable: true })
  opticaId: number | null;

  @ManyToOne(() => Optica, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'opticaId' })
  optica?: Optica | null;

  /** Sucursal donde trabaja; `null` = todas (el dueño). */
  @Column({ type: 'int', nullable: true })
  branchId: number | null;

  /** Porcentaje de comisión sobre lo que vende (0–100). */
  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  commissionRate: string;

  /** El administrador de la óptica puede desactivar una cuenta sin borrarla. */
  @Column({ default: true })
  active: boolean;

  /**
   * Cuándo confirmó su correo con un código. Las cuentas que crea un administrador lo
   * confirman al activarse; las que se registran solas, antes de poder entrar.
   */
  @Column({ type: 'timestamptz', nullable: true })
  emailVerifiedAt: Date | null;

  /**
   * `false` mientras el administrador no aprueba a quien se registró para unirse a su
   * óptica con el código.
   */
  @Column({ default: true })
  approved: boolean;

  /** Contraseñas incorrectas seguidas; al llegar al tope la cuenta se bloquea un rato. */
  @Column({ type: 'int', default: 0, select: false })
  failedLogins: number;

  @Column({ type: 'timestamptz', nullable: true, select: false })
  lockedUntil: Date | null;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  /** Cuándo aceptó los Términos y el Aviso de Privacidad, y qué versión. */
  @Column({ type: 'timestamptz', nullable: true })
  termsAcceptedAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  termsVersion: string | null;

  @CreateDateColumn()
  createdAt: Date;
}

/**
 * La cuenta está activa y, salvo el administrador de la plataforma y los clientes, pertenece a
 * una óptica activa. Requiere la relación `optica` cargada.
 */
export function isEnabled(
  user: Pick<User, 'active' | 'role' | 'optica'>,
): boolean {
  if (!user.active) return false;
  if (user.role === UserRole.Admin || user.role === UserRole.Customer) {
    return true;
  }
  return !!user.optica?.active;
}

/** Puede entrar: habilitada, con el correo confirmado y aprobada por su óptica. */
export function canSignIn(
  user: Pick<
    User,
    'active' | 'role' | 'optica' | 'emailVerifiedAt' | 'approved'
  >,
): boolean {
  return isEnabled(user) && !!user.emailVerifiedAt && user.approved;
}

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  branchId: number | null;
  optica: { id: number; name: string; slug: string } | null;
}

/** Requiere la relación `optica` cargada. */
export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    branchId: user.branchId,
    optica: user.optica
      ? { id: user.optica.id, name: user.optica.name, slug: user.optica.slug }
      : null,
  };
}
