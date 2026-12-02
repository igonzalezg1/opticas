// Genera src/environments/environment.ts a partir de .env. Corre solo antes de
// `npm start`, `npm run ios`, `npm run android`, `npm test` y `npm run lint`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadEnv } from './env.mjs';

const env = loadEnv();

function urlFrom(name, required) {
  const value = (env[name] ?? '').trim().replace(/\/+$/, '');
  if (!value && !required) return null;
  // La app no tiene un origen propio como la web: la URL debe ser completa.
  if (!/^https?:\/\//.test(value)) {
    console.error(
      `${name} debe ser una URL http(s) completa, por ejemplo http://localhost:3000/api.`
    );
    process.exit(1);
  }
  return value;
}

// Pública X25519 del API: todo lo que se manda y recibe va cifrado con ella.
const payloadPublicKey = (env.APP_PAYLOAD_PUBLIC_KEY ?? '').trim();
if (!/^[\w-]{43}$/.test(payloadPublicKey)) {
  console.error(
    'APP_PAYLOAD_PUBLIC_KEY debe ser la pública del API (la imprime `npm run crypto:keygen` en backend/).'
  );
  process.exit(1);
}

const environment = {
  apiUrl: urlFrom('APP_API_URL', true),
  androidApiUrl: urlFrom('APP_API_URL_ANDROID', false),
  // Los textos legales viven en la web; la app los abre en el navegador.
  webUrl: urlFrom('APP_WEB_URL', true),
  payloadPublicKey,
};

const out = new URL('../src/environments/environment.ts', import.meta.url);
mkdirSync(new URL('./', out), { recursive: true });
writeFileSync(
  out,
  `// Archivo generado desde .env por scripts/generate-environment.mjs. No editar a mano.
export interface Environment {
  /** Base de las rutas del API, sin diagonal final. */
  apiUrl: string;
  /** Base del API vista desde Android; \`null\` = la misma que \`apiUrl\`. */
  androidApiUrl: string | null;
  /** Dirección de la web, sin diagonal final; ahí están los Términos y el Aviso de Privacidad. */
  webUrl: string;
  /** Pública X25519 del API con que se cifran las peticiones y respuestas. */
  payloadPublicKey: string;
}

export const environment: Environment = ${JSON.stringify(environment, null, 2)};
`
);
console.log(`environment.ts generado (API: ${environment.apiUrl})`);
