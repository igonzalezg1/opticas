import type { ConfigService } from '@nestjs/config';

/** El código que se acepta mientras el correo y los SMS no salen de verdad. */
export const SIMULATED_CODE = '000000';

type Env = Pick<ConfigService, 'get'>;

/**
 * Con `SIMULATED_SERVICES=true` (o en local sin SMTP) nada sale a un proveedor: los códigos son
 * siempre `SIMULATED_CODE`, el correo se escribe en el log y los cobros los aprueba un Conekta
 * falso. Sirve para probar todos los flujos antes de contratar Brevo y Conekta.
 */
export function servicesSimulated(config: Env): boolean {
  const explicit = config.get<string>('SIMULATED_SERVICES');
  if (explicit === 'true' || explicit === 'false') return explicit === 'true';
  return (
    config.get<string>('NODE_ENV') !== 'production' &&
    !config.get<string>('SMTP_HOST')
  );
}
