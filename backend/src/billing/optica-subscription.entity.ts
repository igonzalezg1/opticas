import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Optica } from '../opticas/optica.entity';
import type { BillingInterval, PlanKey } from './plans';

/** `trialing` = prueba gratis · los demás vienen de Conekta. */
export type SubscriptionStatus =
  'trialing' | 'active' | 'past_due' | 'canceled';

/**
 * Suscripción de la óptica. Se crea en prueba la primera vez que se consulta.
 * - `plan`/`interval`: lo que tiene hoy, vigente hasta `paidUntil`.
 * - `nextPlan`/`nextInterval`: lo que se cobrará en la renovación (difiere tras bajar de plan).
 */
@Entity('optica_subscriptions')
export class OpticaSubscription {
  @PrimaryColumn()
  opticaId: number;

  @OneToOne(() => Optica, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'opticaId' })
  optica?: Optica;

  @Column({ type: 'varchar', length: 20, default: 'basico' })
  plan: PlanKey;

  @Column({ type: 'varchar', length: 10, default: 'month' })
  interval: BillingInterval;

  @Column({ type: 'varchar', length: 20, default: 'basico' })
  nextPlan: PlanKey;

  @Column({ type: 'varchar', length: 10, default: 'month' })
  nextInterval: BillingInterval;

  @Column({ type: 'varchar', length: 20, default: 'trialing' })
  status: SubscriptionStatus;

  /** Fin de la prueba gratis. */
  @Column({ type: 'timestamptz' })
  trialEndsAt: Date;

  /** Hasta cuándo está pagado; la renovación se cobra ese día. */
  @Column({ type: 'timestamptz', nullable: true })
  paidUntil: Date | null;

  @Index()
  @Column({ type: 'varchar', length: 60, nullable: true, select: false })
  conektaCustomerId: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true, select: false })
  cardId: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  cardBrand: string | null;

  @Column({ type: 'varchar', length: 4, nullable: true })
  cardLast4: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
