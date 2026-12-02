import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Optica } from '../opticas/optica.entity';
import type { BillingInterval, PlanKey } from './plans';

/** Un cobro pagado en Conekta: cada renovación y los ajustes al subir de plan. */
@Entity('billing_charges')
@Index(['opticaId', 'createdAt'])
export class BillingCharge {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  opticaId: number;

  @ManyToOne(() => Optica, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'opticaId' })
  optica?: Optica;

  /** Orden de Conekta; evita registrar dos veces el mismo cobro. */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 60 })
  orderId: string;

  /** Pesos MXN. */
  @Column({ type: 'numeric', precision: 10, scale: 2 })
  amount: string;

  @Column({ type: 'varchar', length: 20 })
  plan: PlanKey;

  @Column({ type: 'varchar', length: 10 })
  interval: BillingInterval;

  @Column({ type: 'varchar', length: 120 })
  description: string;

  @Column({ type: 'varchar', length: 4, nullable: true })
  cardLast4: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
