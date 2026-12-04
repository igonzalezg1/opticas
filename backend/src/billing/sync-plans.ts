/** Crea en Conekta los planes de Nítido que falten (`npm run plans:sync`). */
import { ConektaHttpClient } from './conekta.client';
import { ensureConektaPlans } from './ensure-plans';

async function main() {
  try {
    process.loadEnvFile();
  } catch {
    /* sin .env: se usan las variables del entorno */
  }
  const privateKey = process.env.CONEKTA_PRIVATE_KEY;
  if (!privateKey) throw new Error('Falta CONEKTA_PRIVATE_KEY en el entorno.');
  console.log(
    'Sincronizando planes en Conekta (pruebas o producción según la llave)…',
  );
  const plans = await ensureConektaPlans(new ConektaHttpClient(privateKey));
  for (const plan of plans) {
    console.log(
      `${plan.created ? '+ creado  ' : '= ya existe'}  ${plan.id}  $${plan.price} MXN`,
    );
  }
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exit(1);
});
