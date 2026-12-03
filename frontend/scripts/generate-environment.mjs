// Genera src/environments/environment.ts a partir de .env. Corre solo antes de
// `npm start`, `npm run build` y `npm test`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadEnv } from './env.mjs';

const env = loadEnv();

const apiUrl = (env.NG_APP_API_URL ?? '').trim().replace(/\/+$/, '');
if (!/^(\/|https?:\/\/)/.test(apiUrl)) {
  console.error('NG_APP_API_URL debe ser una ruta (/api) o una URL http(s) completa.');
  process.exit(1);
}

// Pública X25519 del API: todo lo que se manda y recibe va cifrado con ella.
const payloadPublicKey = (env.NG_APP_PAYLOAD_PUBLIC_KEY ?? '').trim();
if (!/^[\w-]{43}$/.test(payloadPublicKey)) {
  console.error(
    'NG_APP_PAYLOAD_PUBLIC_KEY debe ser la pública del API (la imprime `npm run crypto:keygen` en backend/).',
  );
  process.exit(1);
}

// Quién responde por la plataforma; aparece en los Términos y en el Aviso de Privacidad.
const legal = {
  name: (env.NG_APP_LEGAL_NAME ?? '').trim() || '[Nombre o razón social del responsable]',
  address: (env.NG_APP_LEGAL_ADDRESS ?? '').trim() || '[Domicilio del responsable]',
  email: (env.NG_APP_LEGAL_EMAIL ?? '').trim() || '[correo de contacto]',
  jurisdiction: (env.NG_APP_LEGAL_JURISDICTION ?? '').trim() || '[ciudad y estado del responsable]',
};
const environment = { apiUrl, payloadPublicKey, legal };

const out = new URL('../src/environments/environment.ts', import.meta.url);
mkdirSync(new URL('./', out), { recursive: true });
writeFileSync(
  out,
  `// Archivo generado desde .env por scripts/generate-environment.mjs. No editar a mano.
export interface Environment {
  /** Base de las rutas del API, sin diagonal final. */
  apiUrl: string;
  /** Pública X25519 del API con que se cifran las peticiones y respuestas. */
  payloadPublicKey: string;
  /** Responsable de la plataforma para los textos legales. */
  legal: { name: string; address: string; email: string; jurisdiction: string };
}

export const environment: Environment = ${JSON.stringify(environment, null, 2)};
`,
);
console.log(`environment.ts generado (API: ${apiUrl})`);
