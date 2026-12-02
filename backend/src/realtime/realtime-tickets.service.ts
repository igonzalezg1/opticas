import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHmac, randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { canSignIn, User } from '../users/user.entity';

export const TICKET_TTL_SECONDS = 60;
const PURPOSE = 'realtime';

interface TicketPayload {
  sub: number;
  ver: number;
  purpose: typeof PURPOSE;
  jti: string;
}

/**
 * Boletos de un solo uso para abrir el WebSocket. Se firman con una llave derivada de la de las
 * sesiones, así que no sirven como sesión HTTP ni una sesión sirve como boleto.
 */
@Injectable()
export class RealtimeTicketsService {
  private readonly secret: string;

  constructor(
    config: ConfigService,
    private readonly jwt: JwtService,
    @InjectDataSource() private readonly data: DataSource,
  ) {
    this.secret = createHmac('sha256', config.getOrThrow<string>('JWT_SECRET'))
      .update('nitido:realtime-ticket')
      .digest('hex');
  }

  async issue(userId: number): Promise<{ ticket: string; expiresIn: number }> {
    const user = await this.data
      .getRepository(User)
      .findOneByOrFail({ id: userId });
    const payload: TicketPayload = {
      sub: user.id,
      ver: user.sessionVersion,
      purpose: PURPOSE,
      jti: randomUUID(),
    };
    return {
      ticket: this.jwt.sign(payload, {
        secret: this.secret,
        algorithm: 'HS256',
        expiresIn: TICKET_TTL_SECONDS,
      }),
      expiresIn: TICKET_TTL_SECONDS,
    };
  }

  /** El usuario del boleto, o `null` si es inválido, venció, ya se usó o la cuenta ya no puede entrar. */
  async redeem(ticket: string): Promise<User | null> {
    let payload: TicketPayload & { exp: number };
    try {
      payload = this.jwt.verify<TicketPayload & { exp: number }>(ticket, {
        secret: this.secret,
        algorithms: ['HS256'],
      });
    } catch {
      return null;
    }
    if (payload.purpose !== PURPOSE || !payload.jti) return null;

    const claimed: unknown = await this.data.query(
      `INSERT INTO realtime_ticket_uses ("jti", "expiresAt") VALUES ($1, $2)
       ON CONFLICT DO NOTHING RETURNING "jti"`,
      [payload.jti, new Date(payload.exp * 1000)],
    );
    if (!Array.isArray(claimed) || !claimed.length) return null;

    const user = await this.data
      .getRepository(User)
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.optica', 'optica')
      .where('user.id = :id', { id: payload.sub })
      .getOne();
    if (!user || user.sessionVersion !== payload.ver || !canSignIn(user)) {
      return null;
    }
    return user;
  }

  async purgeExpired(): Promise<void> {
    await this.data.query(
      `DELETE FROM realtime_ticket_uses WHERE "expiresAt" < now()`,
    );
  }
}
