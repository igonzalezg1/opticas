import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';

export const EXPORT_TICKET_TTL_SECONDS = 120;

interface TicketPayload {
  sub: number;
  ver: number;
  exp: number;
}

/**
 * Boletos de corta vida para descargar la copia de datos desde el navegador, que no puede mandar
 * la sesión ni cifrar la petición. Se firman con una llave derivada de la de las sesiones, así
 * que no sirven como sesión. No son de un solo uso: el gestor de descargas del teléfono repite la
 * petición.
 */
@Injectable()
export class ExportTicketsService {
  private readonly secret: Buffer;

  constructor(config: ConfigService) {
    this.secret = createHmac('sha256', config.getOrThrow<string>('JWT_SECRET'))
      .update('export-ticket')
      .digest();
  }

  issue(userId: number, sessionVersion: number): string {
    const payload: TicketPayload = {
      sub: userId,
      ver: sessionVersion,
      exp: Math.floor(Date.now() / 1000) + EXPORT_TICKET_TTL_SECONDS,
    };
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return `${body}.${this.sign(body)}`;
  }

  /** A quién pertenece el boleto, o `null` si no es válido o ya venció. */
  redeem(ticket: string): { userId: number; sessionVersion: number } | null {
    const [body, signature, ...rest] = ticket.split('.');
    if (!body || !signature || rest.length) return null;
    const expected = Buffer.from(this.sign(body));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      return null;
    }
    try {
      const payload = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8'),
      ) as TicketPayload;
      if (payload.exp * 1000 < Date.now()) return null;
      return { userId: payload.sub, sessionVersion: payload.ver };
    } catch {
      return null;
    }
  }

  private sign(body: string): string {
    return createHmac('sha256', this.secret).update(body).digest('base64url');
  }
}
