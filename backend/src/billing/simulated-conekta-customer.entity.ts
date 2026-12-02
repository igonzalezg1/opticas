import { Column, Entity, PrimaryColumn } from 'typeorm';
import type {
  ConektaCard,
  ConektaOrder,
  ConektaSubscription,
} from './conekta.client';

export interface SimulatedConektaState {
  cards: ConektaCard[];
  subscription: ConektaSubscription | null;
  orders: ConektaOrder[];
}

/** El estado que Conekta guardaría de un cliente, mientras no hay pasarela contratada. */
@Entity('simulated_conekta_customers')
export class SimulatedConektaCustomer {
  @PrimaryColumn({ type: 'varchar', length: 60 })
  id: string;

  @Column({ type: 'jsonb' })
  state: SimulatedConektaState;
}
