import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { IsNull, MoreThan, Repository } from 'typeorm';
import { normalizePhone } from '../common/mexico';
import { servicesSimulated, SIMULATED_CODE } from '../common/simulated';
import { NotificationsService } from '../notifications/notifications.service';
import { PhoneCode } from './phone-code.entity';

const CODE_LIFETIME_MS = 10 * 60_000;
const COOLDOWN_MS = 60_000;
const MAX_ATTEMPTS = 5;
const TOKEN_PURPOSE = 'portal_phone';
const INVALID_CODE = 'El código no es válido o ya venció. Pide uno nuevo.';

interface PhoneTokenPayload {
  purpose: string;
  phone: string;
}

@Injectable()
export class PhoneVerificationService {
  private readonly secret: string;
  private readonly tokenSecret: string;
  private readonly simulated: boolean;

  constructor(
    @InjectRepository(PhoneCode) private readonly codes: Repository<PhoneCode>,
    private readonly jwt: JwtService,
    private readonly notifications: NotificationsService,
    config: ConfigService,
  ) {
    this.secret = config.getOrThrow<string>('JWT_SECRET');
    // Otra llave derivada: un token de sesión nunca valida aquí ni este token abre una sesión.
    this.tokenSecret = createHmac('sha256', this.secret)
      .update(TOKEN_PURPOSE)
      .digest('hex');
    this.simulated = servicesSimulated(config);
  }

  async request(rawPhone: string): Promise<{ sent: true; simulated: boolean }> {
    const phone = this.requirePhone(rawPhone);
    const recent = await this.codes.exists({
      where: {
        phone,
        createdAt: MoreThan(new Date(Date.now() - COOLDOWN_MS)),
      },
    });
    if (recent) {
      throw new HttpException(
        {
          message: 'Espera un minuto antes de pedir otro código.',
          code: 'CODE_COOLDOWN',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.codes.update(
      { phone, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    const code = this.simulated
      ? SIMULATED_CODE
      : randomInt(0, 1_000_000).toString().padStart(6, '0');
    await this.codes.save(
      this.codes.create({
        phone,
        codeHash: this.hash(code),
        expiresAt: new Date(Date.now() + CODE_LIFETIME_MS),
      }),
    );
    await this.notifications.send({
      opticaId: null,
      channel: 'sms',
      to: phone,
      body: `Tu código de verificación es ${code}. Vence en 10 minutos.`,
    });
    return { sent: true, simulated: this.simulated };
  }

  async verify(
    rawPhone: string,
    code: string,
  ): Promise<{ phoneToken: string }> {
    const phone = this.requirePhone(rawPhone);
    const current = await this.codes
      .createQueryBuilder('c')
      .addSelect('c.codeHash')
      .where('c.phone = :phone AND c.usedAt IS NULL AND c.expiresAt > now()', {
        phone,
      })
      .orderBy('c.createdAt', 'DESC')
      .addOrderBy('c.id', 'DESC')
      .getOne();
    if (!current) throw new BadRequestException(INVALID_CODE);

    if (!this.matches(code, current.codeHash)) {
      const attempts = current.attempts + 1;
      await this.codes.update(current.id, {
        attempts,
        usedAt: attempts >= MAX_ATTEMPTS ? new Date() : null,
      });
      throw new BadRequestException(
        attempts >= MAX_ATTEMPTS
          ? 'Demasiados intentos con este código. Pide uno nuevo.'
          : INVALID_CODE,
      );
    }

    const claimed = await this.codes.update(
      { id: current.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (!claimed.affected) throw new BadRequestException(INVALID_CODE);
    const payload: PhoneTokenPayload = { purpose: TOKEN_PURPOSE, phone };
    return {
      phoneToken: await this.jwt.signAsync(payload, {
        secret: this.tokenSecret,
        expiresIn: '30m',
        algorithm: 'HS256',
      }),
    };
  }

  /** El teléfono verificado que ampara el token, o 401. */
  async phoneOf(token: string): Promise<string> {
    try {
      const payload = await this.jwt.verifyAsync<PhoneTokenPayload>(token, {
        secret: this.tokenSecret,
        algorithms: ['HS256'],
      });
      if (payload.purpose === TOKEN_PURPOSE && normalizePhone(payload.phone)) {
        return payload.phone;
      }
    } catch {
      // Se responde igual que con un token que no es de este servicio.
    }
    throw new UnauthorizedException({
      message: 'Verifica tu teléfono de nuevo para continuar.',
      code: 'PHONE_TOKEN_INVALID',
    });
  }

  private requirePhone(raw: string): string {
    const phone = normalizePhone(raw);
    if (!phone) {
      throw new BadRequestException('El teléfono debe tener 10 dígitos');
    }
    return phone;
  }

  private hash(code: string): string {
    return createHmac('sha256', this.secret).update(code).digest('hex');
  }

  private matches(code: string, expected: string): boolean {
    return timingSafeEqual(
      Buffer.from(this.hash(code), 'hex'),
      Buffer.from(expected, 'hex'),
    );
  }
}
