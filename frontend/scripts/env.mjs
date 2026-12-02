import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const ROOT = new URL('../', import.meta.url);

/** Variables de `.env` (o de `.env.example` si aún no existe), con las del sistema por encima. */
export function loadEnv() {
  const own = new URL('.env', ROOT);
  const template = new URL('.env.example', ROOT);
  const file = existsSync(own) ? own : template;
  if (file === template) {
    console.warn('No existe frontend/.env; se usan los valores de .env.example.');
  }
  return { ...parseEnv(readFileSync(file, 'utf8')), ...process.env };
}
