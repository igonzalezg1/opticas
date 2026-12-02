import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import {
  ConektaCard,
  ConektaClient,
  ConektaError,
  ConektaOrder,
  ConektaSubscription,
} from './conekta.client';
import { SimulatedConektaCustomer } from './simulated-conekta-customer.entity';

/** Token que simula una tarjeta rechazada por el banco. */
export const SIMULATED_DECLINED_TOKEN = 'tok_test_declined';

const PRICES: Record<string, number> = {};
export function registerSimulatedPrice(planId: string, pesos: number): void {
  PRICES[planId] = pesos * 100;
}

const now = () => Math.floor(Date.now() / 1000);
const periodOf = (planId: string) =>
  (planId.endsWith('-anual') ? 365 : 30) * 86_400;

/**
 * Conekta falso para probar la suscripción sin pasarela: acepta cualquier token como tarjeta
 * aprobada (salvo `SIMULATED_DECLINED_TOKEN`) y renueva solo al vencer el periodo.
 */
export class ConektaSimulatedClient extends ConektaClient {
  constructor(private readonly data: DataSource) {
    super();
  }

  private get repo() {
    return this.data.getRepository(SimulatedConektaCustomer);
  }

  private async load(customerId: string): Promise<SimulatedConektaCustomer> {
    const row = await this.repo.findOneBy({ id: customerId });
    if (!row) throw new ConektaError(404, 'El cliente no existe.');
    return row;
  }

  private charge(row: SimulatedConektaCustomer, amount: number): ConektaOrder {
    const card = row.state.cards.at(-1);
    const order: ConektaOrder = {
      id: `ord_sim_${randomUUID().slice(0, 12)}`,
      amount,
      payment_status: 'paid',
      charges: {
        data: [{ payment_method: { brand: card?.brand, last4: card?.last4 } }],
      },
    };
    row.state.orders.push(order);
    return order;
  }

  async createCustomer(): Promise<string> {
    const id = `cus_sim_${randomUUID().slice(0, 12)}`;
    await this.repo.save({
      id,
      state: { cards: [], subscription: null, orders: [] },
    });
    return id;
  }

  async addCard(customerId: string, tokenId: string): Promise<ConektaCard> {
    if (tokenId === SIMULATED_DECLINED_TOKEN) {
      throw new ConektaError(402, 'La tarjeta fue rechazada por el banco.');
    }
    const row = await this.load(customerId);
    const digits = tokenId.replace(/\D/g, '');
    const card: ConektaCard = {
      id: `src_sim_${randomUUID().slice(0, 12)}`,
      brand: 'visa',
      last4: digits.length >= 4 ? digits.slice(-4) : '4242',
    };
    row.state.cards.push(card);
    await this.repo.save(row);
    return card;
  }

  async subscribe(
    customerId: string,
    planId: string,
    cardId: string,
    firstChargeAt?: number,
  ): Promise<ConektaSubscription> {
    const row = await this.load(customerId);
    const start = now();
    const inTrial = !!firstChargeAt && firstChargeAt > start;
    const subscription: ConektaSubscription = {
      id: `sub_sim_${randomUUID().slice(0, 12)}`,
      status: inTrial ? 'in_trial' : 'active',
      plan_id: planId,
      customer_id: customerId,
      card_id: cardId,
      billing_cycle_start: inTrial ? null : start,
      billing_cycle_end: inTrial ? null : start + periodOf(planId),
      trial_end: inTrial ? firstChargeAt : null,
      last_billing_cycle_order_id: null,
    };
    if (!inTrial) {
      subscription.last_billing_cycle_order_id = this.charge(
        row,
        PRICES[planId] ?? 0,
      ).id;
    }
    row.state.subscription = subscription;
    await this.repo.save(row);
    return subscription;
  }

  async updateSubscription(
    customerId: string,
    changes: { plan_id?: string; card_id?: string },
  ): Promise<ConektaSubscription> {
    const row = await this.load(customerId);
    const subscription = this.current(row);
    Object.assign(subscription, changes);
    await this.repo.save(row);
    return subscription;
  }

  /** Al consultarla, cobra las renovaciones que ya vencieron. */
  async subscription(customerId: string): Promise<ConektaSubscription> {
    const row = await this.load(customerId);
    const subscription = this.current(row);
    if (
      subscription.status === 'in_trial' ||
      subscription.status === 'active'
    ) {
      let end = subscription.billing_cycle_end ?? subscription.trial_end ?? 0;
      let renewed = false;
      while (end && end <= now()) {
        subscription.billing_cycle_start = end;
        end += periodOf(subscription.plan_id);
        subscription.billing_cycle_end = end;
        subscription.status = 'active';
        subscription.last_billing_cycle_order_id = this.charge(
          row,
          PRICES[subscription.plan_id] ?? 0,
        ).id;
        renewed = true;
      }
      if (renewed) await this.repo.save(row);
    }
    return subscription;
  }

  async cancel(customerId: string): Promise<ConektaSubscription> {
    const row = await this.load(customerId);
    const subscription = this.current(row);
    subscription.status = 'canceled';
    await this.repo.save(row);
    return subscription;
  }

  async order(orderId: string): Promise<ConektaOrder> {
    const row = await this.repo
      .createQueryBuilder('customer')
      .where(`customer.state -> 'orders' @> :match::jsonb`, {
        match: JSON.stringify([{ id: orderId }]),
      })
      .getOne();
    const order = row?.state.orders.find((item) => item.id === orderId);
    if (!order) throw new ConektaError(404, 'La orden no existe.');
    return order;
  }

  async createOrder(input: {
    customerId: string;
    amount: number;
  }): Promise<ConektaOrder> {
    const row = await this.load(input.customerId);
    const order = this.charge(row, input.amount);
    await this.repo.save(row);
    return order;
  }

  private current(row: SimulatedConektaCustomer): ConektaSubscription {
    if (!row.state.subscription) {
      throw new ConektaError(404, 'El cliente no tiene suscripción.');
    }
    return row.state.subscription;
  }
}
