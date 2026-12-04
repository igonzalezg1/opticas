import { randomInt } from 'node:crypto';
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { FiscalData } from '../patients/patient.entity';

/**
 * Una óptica (la cuenta que paga Nítido). Cada persona del personal pertenece a una y solo ve
 * los datos de la suya; sus sucursales están en `branches`.
 */
@Entity('opticas')
export class Optica {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  /** Su dirección en el portal público: `/opticas/<slug>`. */
  @Column({ unique: true })
  slug: string;

  /**
   * Lo comparte el dueño para que su personal se registre en esta óptica, p. ej.
   * `K7M2-QX9P`. Quien se registra con él queda pendiente de aprobación.
   */
  @Column({ unique: true })
  joinCode: string;

  /** Zona horaria por omisión; cada sucursal tiene la suya. */
  @Column({ default: 'America/Mexico_City' })
  timezone: string;

  /** Una óptica desactivada deja fuera a todo su personal y sale del portal. */
  @Column({ default: true })
  active: boolean;

  /** Cuándo la cerró su dueño al eliminar su cuenta; sus datos se borran después. */
  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  /** Lo que el público lee en el perfil de la óptica. */
  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'uuid', nullable: true })
  logoImageId: string | null;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', nullable: true })
  whatsapp: string | null;

  @Column({ type: 'varchar', nullable: true })
  contactEmail: string | null;

  @Column({ type: 'varchar', nullable: true })
  website: string | null;

  /** `true` = aparece en el portal público con sus sucursales y su catálogo. */
  @Column({ default: false })
  published: boolean;

  /** Horas que dura un apartado del portal antes de vencer solo. */
  @Column({ type: 'int', default: 48 })
  reservationHours: number;

  /** Apartados activos que puede tener una misma persona (por teléfono) en esta óptica. */
  @Column({ type: 'int', default: 2 })
  maxActiveReservations: number;

  /** Datos fiscales del emisor para facturar (CFDI 4.0). */
  @Column({ type: 'jsonb', nullable: true })
  fiscal: FiscalData | null;

  @CreateDateColumn()
  createdAt: Date;
}

/** Sin 0/O ni 1/I/L, que se confunden al dictarlos. */
const JOIN_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function newJoinCode(): string {
  const pick = () =>
    Array.from(
      { length: 4 },
      () => JOIN_ALPHABET[randomInt(JOIN_ALPHABET.length)],
    ).join('');
  return `${pick()}-${pick()}`;
}

/** Acepta el código con o sin guion y en minúsculas. */
export function normalizeJoinCode(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

export function slugify(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'optica'
  );
}
