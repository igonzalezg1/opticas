type Env = Record<string, unknown>;

const isSet = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

/**
 * Revisa las variables de entorno al arrancar y falla con la lista completa de
 * lo que falta, en lugar de tronar más tarde en el primer uso.
 */
export function validateEnv(env: Env): Env {
  const problems: string[] = [];

  if (!isSet(env.JWT_SECRET) || env.JWT_SECRET.length < 32) {
    problems.push('JWT_SECRET debe tener al menos 32 caracteres');
  }
  if (!isSet(env.DB_USER)) problems.push('DB_USER es obligatoria');
  if (!isSet(env.DB_NAME) || !/^\w+$/.test(env.DB_NAME)) {
    problems.push('DB_NAME debe contener solo letras, números y guion bajo');
  }
  // `DB_DROP_SCHEMA` borra todas las tablas al conectar: solo para la base de pruebas.
  if (
    env.DB_DROP_SCHEMA === 'true' &&
    !(isSet(env.DB_NAME) && env.DB_NAME.endsWith('_test'))
  ) {
    problems.push(
      'DB_DROP_SCHEMA=true solo se permite con una base cuyo nombre termine en _test',
    );
  }
  for (const name of [
    'PORT',
    'DB_PORT',
    'DB_POOL_SIZE',
    'TRUST_PROXY',
    'THROTTLE_LIMIT',
    'SMTP_PORT',
    'REALTIME_HEARTBEAT_MS',
  ]) {
    if (isSet(env[name]) && !/^\d+$/.test(env[name])) {
      problems.push(`${name} debe ser un número entero`);
    }
  }

  // Todo lo que viaja entre los clientes y el API va cifrado con esta llave (ver common/crypto).
  if (
    !isSet(env.PAYLOAD_PRIVATE_KEY) ||
    Buffer.from(env.PAYLOAD_PRIVATE_KEY, 'base64url').length !== 32
  ) {
    problems.push(
      'PAYLOAD_PRIVATE_KEY debe ser una llave X25519 en base64url (genera una con npm run crypto:keygen)',
    );
  }

  // Duración de las sesiones, con el formato de `ms`: 45m, 12h, 30d…
  for (const name of ['JWT_EXPIRES_IN', 'JWT_REMEMBER_EXPIRES_IN']) {
    if (isSet(env[name]) && !/^\d+[smhdw]$/.test(env[name])) {
      problems.push(`${name} debe ser una duración como 12h o 30d`);
    }
  }

  // Con SIMULATED_SERVICES=true no hace falta SMTP ni Conekta: los códigos son fijos y los cobros
  // los aprueba un Conekta falso (ver common/simulated.ts).
  // Correo (códigos para restablecer la contraseña e invitaciones). En local, sin SMTP_HOST los
  // correos se escriben en el log; en producción deben salir de verdad.
  const simulated = env.SIMULATED_SERVICES === 'true';
  if (env.NODE_ENV === 'production' && !simulated && !isSet(env.SMTP_HOST)) {
    problems.push(
      'SMTP_HOST es obligatoria en producción (sin ella no llegan los códigos de acceso)',
    );
  }

  // Cobro de suscripciones con Conekta. En local se puede omitir (los pagos quedan apagados).
  if (
    env.NODE_ENV === 'production' &&
    !simulated &&
    !isSet(env.CONEKTA_PRIVATE_KEY)
  ) {
    problems.push(
      'CONEKTA_PRIVATE_KEY es obligatoria en producción (sin ella no se cobra)',
    );
  }

  if (isSet(env.REDIS_URL) && !/^rediss?:\/\//.test(env.REDIS_URL)) {
    problems.push('REDIS_URL debe empezar con redis:// o rediss://');
  }

  for (const name of [
    'SWAGGER_ENABLED',
    'PAYLOAD_ENCRYPTION_REQUIRED',
    'SIMULATED_SERVICES',
    'INVOICING_ENABLED',
  ]) {
    if (isSet(env[name]) && !['true', 'false'].includes(env[name])) {
      problems.push(`${name} debe ser true o false`);
    }
  }

  if (problems.length) {
    throw new Error(
      `Configuración incompleta en backend/.env (plantilla: .env.example):\n- ${problems.join('\n- ')}`,
    );
  }
  return env;
}
