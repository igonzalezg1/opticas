import { ConektaHttpClient } from './conekta.client';
import { conektaPlanId, INTERVALS, PLAN_KEYS, PLANS } from './plans';

export interface SyncedPlan {
  id: string;
  price: number;
  created: boolean;
}

/**
 * Crea en Conekta los planes de Nítido que falten. Es idempotente: los que ya existen no se
 * tocan. Conekta no permite cambiar el precio de un plan con suscriptores; para cambiar precios
 * hay que crear ids nuevos (p. ej. `nitido-basico-mensual-v2`) y migrar.
 */
export async function ensureConektaPlans(
  client: ConektaHttpClient,
): Promise<SyncedPlan[]> {
  const result: SyncedPlan[] = [];
  for (const key of PLAN_KEYS) {
    for (const interval of INTERVALS) {
      const id = conektaPlanId(key, interval);
      const price = PLANS[key].prices[interval];
      const created = await client.ensurePlan({
        id,
        name: `Nítido ${PLANS[key].name} ${interval === 'year' ? 'anual' : 'mensual'}`,
        amount: Math.round(price * 100),
        interval,
      });
      result.push({ id, price, created });
    }
  }
  return result;
}
