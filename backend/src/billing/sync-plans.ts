/**
 * Crea en Conekta los planes de Nítido que falten (`npm run plans:sync`). Es idempotente: los
 * que ya existen no se tocan. Conekta no permite cambiar el precio de un plan con suscriptores;
 * para cambiar precios hay que crear ids nuevos (p. ej. `nitido-basico-mensual-v2`) y migrar.
 */
import { ConektaHttpClient } from './conekta.client';
import { conektaPlanId, INTERVALS, PLAN_KEYS, PLANS } from './plans';

async function main() {
  try {
    process.loadEnvFile();
  } catch {
    /* sin .env: se usan las variables del entorno */
  }
  const privateKey = process.env.CONEKTA_PRIVATE_KEY;
  if (!privateKey) throw new Error('Falta CONEKTA_PRIVATE_KEY en el entorno.');
  const client = new ConektaHttpClient(privateKey);
  console.log(
    'Sincronizando planes en Conekta (pruebas o producción según la llave)…',
  );
  for (const key of PLAN_KEYS) {
    for (const interval of INTERVALS) {
      const id = conektaPlanId(key, interval);
      const created = await client.ensurePlan({
        id,
        name: `Nítido ${PLANS[key].name} ${interval === 'year' ? 'anual' : 'mensual'}`,
        amount: Math.round(PLANS[key].prices[interval] * 100),
        interval,
      });
      console.log(
        `${created ? '+ creado  ' : '= ya existe'}  ${id}  $${PLANS[key].prices[interval]} MXN`,
      );
    }
  }
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exit(1);
});
