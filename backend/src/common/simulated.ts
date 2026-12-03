import type { ConfigService } from '@nestjs/config';

/** El código que se acepta mientras el correo no sale de verdad. */
export const SIMULATED_CODE = '000000';

type Env = Pick<ConfigService, 'get'>;

/**
 * Con `SIMULATED_SERVICES=true` (o en local sin SMTP) los cobros los aprueba un Conekta falso y
 * el timbrado es de prueba. El correo se rige por `SMTP_HOST`: con él sale de verdad; sin él se
 * escribe en el log y los códigos son siempre `SIMULATED_CODE` (ver `codesSimulated`).
 */
export function servicesSimulated(config: Env): boolean {
  const explicit = config.get<string>('SIMULATED_SERVICES');
  if (explicit === 'true' || explicit === 'false') return explicit === 'true';
  return (
    config.get<string>('NODE_ENV') !== 'production' &&
    !config.get<string>('SMTP_HOST')
  );
}

/** Con SMTP configurado el correo sale de verdad, así que el código también debe ser real. */
export function codesSimulated(config: Env): boolean {
  return servicesSimulated(config) && !config.get<string>('SMTP_HOST');
}
