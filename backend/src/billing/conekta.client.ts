import { BadGatewayException, Logger } from '@nestjs/common';

const API = 'https://api.conekta.io';

export interface ConektaPlanInput {
  id: string;
  name: string;
  /** Centavos. */
  amount: number;
  interval: 'month' | 'year';
}

export interface ConektaCard {
  id: string;
  brand: string;
  last4: string;
}

export interface ConektaSubscription {
  id: string;
  /** `active`, `past_due` (cobro fallido), `canceled`, `paused` o `in_trial`. */
  status: string;
  plan_id: string;
  customer_id: string;
  card_id: string | null;
  /** Segundos desde 1970. */
  billing_cycle_start?: number | null;
  billing_cycle_end?: number | null;
  trial_end?: number | null;
  last_billing_cycle_order_id?: string | null;
}

export interface ConektaOrder {
  id: string;
  /** Centavos. */
  amount: number;
  payment_status: string;
  charges?: { data: { payment_method?: { brand?: string; last4?: string } }[] };
}

/** Error que regresó Conekta, con el mensaje que ellos redactan para el usuario. */
export class ConektaError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * La cuenta de Conekta es de Zelunko y la comparten sus productos: cada cliente y cada orden
 * lleva el suyo para separar ingresos en el panel.
 */
export const CONEKTA_PRODUCT = { product: 'nitido' };

/** Conekta solo acepta letras en el nombre: "Óptica 24 horas" → "Óptica horas". */
export function customerName(name: string): string {
  const clean = name
    .replace(/[^\p{L}\s.'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length >= 2 ? clean.slice(0, 100) : 'Optica Nítido';
}

/** Lo que el servicio de cobro necesita de Conekta; en pruebas se sustituye por uno falso. */
export abstract class ConektaClient {
  abstract createCustomer(input: {
    name: string;
    email: string;
  }): Promise<string>;
  abstract addCard(customerId: string, tokenId: string): Promise<ConektaCard>;
  abstract subscribe(
    customerId: string,
    planId: string,
    cardId: string,
    firstChargeAt?: number,
  ): Promise<ConektaSubscription>;
  abstract updateSubscription(
    customerId: string,
    changes: { plan_id?: string; card_id?: string },
  ): Promise<ConektaSubscription>;
  abstract subscription(customerId: string): Promise<ConektaSubscription>;
  abstract cancel(customerId: string): Promise<ConektaSubscription>;
  abstract order(orderId: string): Promise<ConektaOrder>;
  abstract createOrder(input: {
    customerId: string;
    paymentSourceId: string;
    amount: number;
    description: string;
  }): Promise<ConektaOrder>;
}

/** Cliente real del API v2 de Conekta (clientes, tarjetas guardadas, planes, órdenes). */
export class ConektaHttpClient extends ConektaClient {
  private readonly logger = new Logger(ConektaHttpClient.name);

  constructor(private readonly privateKey: string) {
    super();
  }

  async createCustomer(input: {
    name: string;
    email: string;
  }): Promise<string> {
    const customer = await this.call<{ id: string }>('POST', '/customers', {
      name: customerName(input.name),
      email: input.email,
      metadata: CONEKTA_PRODUCT,
    });
    return customer.id;
  }

  addCard(customerId: string, tokenId: string): Promise<ConektaCard> {
    return this.call('POST', `/customers/${customerId}/payment_sources`, {
      type: 'card',
      token_id: tokenId,
    });
  }

  /** Crea (o reemplaza) la suscripción. Cobra en el momento, salvo que se indique el primer cobro. */
  subscribe(
    customerId: string,
    planId: string,
    cardId: string,
    firstChargeAt?: number,
  ): Promise<ConektaSubscription> {
    return this.call('POST', `/customers/${customerId}/subscription`, {
      plan_id: planId,
      card_id: cardId,
      // Conekta lo llama periodo de prueba: no cobra hasta esa fecha (en segundos).
      ...(firstChargeAt && { trial_end: firstChargeAt }),
    });
  }

  /** Cambia el plan (aplica desde la siguiente renovación) o la tarjeta. */
  updateSubscription(
    customerId: string,
    changes: { plan_id?: string; card_id?: string },
  ): Promise<ConektaSubscription> {
    return this.call('PUT', `/customers/${customerId}/subscription`, changes);
  }

  subscription(customerId: string): Promise<ConektaSubscription> {
    return this.call('GET', `/customers/${customerId}/subscription`);
  }

  cancel(customerId: string): Promise<ConektaSubscription> {
    return this.call('POST', `/customers/${customerId}/subscription/cancel`);
  }

  order(orderId: string): Promise<ConektaOrder> {
    return this.call('GET', `/orders/${orderId}`);
  }

  /** Cobro único a una tarjeta guardada (el ajuste al subir de plan). `amount` en centavos. */
  createOrder(input: {
    customerId: string;
    paymentSourceId: string;
    amount: number;
    description: string;
  }): Promise<ConektaOrder> {
    return this.call('POST', '/orders', {
      currency: 'MXN',
      customer_info: { customer_id: input.customerId },
      line_items: [
        {
          name: input.description.slice(0, 250),
          unit_price: input.amount,
          quantity: 1,
        },
      ],
      charges: [
        {
          payment_method: {
            type: 'card',
            payment_source_id: input.paymentSourceId,
          },
        },
      ],
      metadata: CONEKTA_PRODUCT,
    });
  }

  /** Crea el plan si no existe; devuelve `false` si ya estaba. */
  async ensurePlan(plan: ConektaPlanInput): Promise<boolean> {
    try {
      await this.call('GET', `/plans/${encodeURIComponent(plan.id)}`);
      return false;
    } catch (err) {
      if (!(err instanceof ConektaError) || err.status !== 404) throw err;
    }
    await this.call('POST', '/plans', {
      ...plan,
      currency: 'MXN',
      frequency: 1,
    });
    return true;
  }

  private async call<T>(
    method: 'GET' | 'POST' | 'PUT',
    path: string,
    body?: object,
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${API}${path}`, {
        method,
        headers: {
          Accept: 'application/vnd.conekta-v2.2.0+json',
          'Accept-Language': 'es',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.privateKey}`,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20_000),
      });
    } catch (err) {
      this.logger.error(`Conekta no respondió (${path}): ${String(err)}`);
      throw new BadGatewayException(
        'No pudimos comunicarnos con el procesador de pagos. Intenta de nuevo.',
      );
    }
    const data = (await response.json().catch(() => null)) as
      (T & { details?: { message?: string }[] }) | null;
    if (!response.ok || !data) {
      const message =
        data?.details?.[0]?.message ??
        'El procesador de pagos rechazó la operación';
      if (response.status !== 404) {
        this.logger.warn(
          `Conekta ${response.status} en ${method} ${path}: ${message}`,
        );
      }
      throw new ConektaError(response.status, message);
    }
    return data;
  }
}
