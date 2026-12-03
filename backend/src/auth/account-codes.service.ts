import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { In, IsNull, MoreThan, Repository } from 'typeorm';
import { BCRYPT_ROUNDS } from '../common/passwords';
import { codesSimulated, SIMULATED_CODE } from '../common/simulated';
import { MailQueueService } from '../mail/mail-queue.service';
import { mailGreeting } from '../mail/mail-template';
import { User } from '../users/user.entity';
import { AccountCode, AccountCodePurpose } from './account-code.entity';

/** Intentos con un mismo código antes de invalidarlo. */
export const MAX_CODE_ATTEMPTS = 5;
/** Tiempo mínimo entre dos códigos que pide la persona (no el administrador) para su cuenta. */
const COOLDOWN_MS = 60_000;
const SELF_SERVICE = [AccountCodePurpose.Reset, AccountCodePurpose.Verify];
/**
 * Con tantos intentos en un día, la cuenta espera más entre código y código: pedir uno nuevo
 * cada minuto para seguir probando deja de servir para adivinarlo.
 */
export const DAILY_ATTEMPTS_BEFORE_SLOWDOWN = 15;
const SLOW_COOLDOWN_MS = 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

const LIFETIME_MS: Record<AccountCodePurpose, number> = {
  [AccountCodePurpose.Reset]: 15 * 60_000,
  [AccountCodePurpose.Invite]: 72 * 60 * 60_000,
  [AccountCodePurpose.Verify]: 30 * 60_000,
};

const INVALID_CODE = 'El código no es válido o ya venció. Pide uno nuevo.';

/**
 * Códigos de 6 dígitos que llegan por correo: confirman el correo de quien se registra, activan
 * la cuenta que dio de alta un administrador y sirven para "¿Olvidaste tu contraseña?". Usar
 * cualquiera de ellos prueba que el correo es de la persona.
 */
@Injectable()
export class AccountCodesService {
  private readonly secret: string;
  private readonly simulated: boolean;
  private readonly appName: string;

  constructor(
    @InjectRepository(AccountCode)
    private readonly codes: Repository<AccountCode>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly mailQueue: MailQueueService,
    config: ConfigService,
  ) {
    this.secret = config.getOrThrow<string>('JWT_SECRET');
    this.simulated = codesSimulated(config);
    this.appName = config.get<string>('APP_NAME', 'Nítido');
  }

  /**
   * Crea un código nuevo (los anteriores dejan de servir) y encola su correo; la cola lo
   * reintenta si el SMTP falla. Devuelve `false` si la persona pidió otro hace muy poco.
   */
  async issue(user: User, purpose: AccountCodePurpose): Promise<boolean> {
    if (SELF_SERVICE.includes(purpose)) {
      const recent = await this.codes.exists({
        where: {
          userId: user.id,
          purpose: In(SELF_SERVICE),
          createdAt: MoreThan(
            new Date(Date.now() - (await this.cooldownFor(user.id))),
          ),
        },
      });
      if (recent) return false;
    }

    await this.codes.update(
      { userId: user.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    const code = this.simulated
      ? SIMULATED_CODE
      : randomInt(0, 1_000_000).toString().padStart(6, '0');
    const expiresAt = new Date(Date.now() + LIFETIME_MS[purpose]);
    await this.codes.save(
      this.codes.create({
        userId: user.id,
        purpose,
        codeHash: this.hash(code),
        expiresAt,
      }),
    );

    await this.mailQueue.enqueue(this.message(user, purpose, code), expiresAt);
    return true;
  }

  /**
   * Pone la contraseña nueva si el código es el vigente. Cierra todas las sesiones y
   * desvincula los Face ID, y quita el bloqueo por intentos fallidos. Como el código llegó a
   * su correo, también lo da por verificado.
   */
  async resetPassword(
    email: string,
    code: string,
    password: string,
  ): Promise<void> {
    const user = await this.redeem(email, code);
    await this.users
      .createQueryBuilder()
      .update(User)
      .set({
        passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
        sessionVersion: () => '"sessionVersion" + 1',
        failedLogins: 0,
        lockedUntil: null,
        emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
      })
      .where('id = :id', { id: user.id })
      .execute();
  }

  /** Confirma el correo de una cuenta recién registrada. */
  async verifyEmail(email: string, code: string): Promise<User> {
    const user = await this.redeem(email, code);
    if (!user.emailVerifiedAt) {
      user.emailVerifiedAt = new Date();
      await this.users.update(user.id, {
        emailVerifiedAt: user.emailVerifiedAt,
      });
    }
    return user;
  }

  /** Revisa el código vigente de la cuenta y lo marca como usado. */
  private async redeem(email: string, code: string): Promise<User> {
    const user = await this.users.findOne({
      where: { email: email.trim().toLowerCase() },
      relations: { optica: true },
    });
    const current = user
      ? await this.codes.findOne({
          where: {
            userId: user.id,
            usedAt: IsNull(),
            expiresAt: MoreThan(new Date()),
          },
          order: { createdAt: 'DESC' },
        })
      : null;
    if (!user || !current) throw new BadRequestException(INVALID_CODE);

    // El intento se cuenta en la misma sentencia que lo admite: varias peticiones a la vez no
    // pueden probar más códigos que el tope.
    const counted = await this.codes
      .createQueryBuilder()
      .update(AccountCode)
      .set({ attempts: () => 'attempts + 1' })
      .where('id = :id AND "usedAt" IS NULL AND attempts < :max', {
        id: current.id,
        max: MAX_CODE_ATTEMPTS,
      })
      .returning('attempts')
      .execute();
    if (!counted.affected) throw new BadRequestException(INVALID_CODE);
    const [{ attempts }] = counted.raw as { attempts: number }[];

    if (!this.matches(code, current.codeHash)) {
      if (attempts >= MAX_CODE_ATTEMPTS) {
        await this.codes.update(current.id, { usedAt: new Date() });
      }
      throw new BadRequestException(
        attempts >= MAX_CODE_ATTEMPTS
          ? 'Demasiados intentos con este código. Pide uno nuevo.'
          : INVALID_CODE,
      );
    }

    const used = await this.codes.update(
      { id: current.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (!used.affected) throw new BadRequestException(INVALID_CODE);
    return user;
  }

  private async cooldownFor(userId: number): Promise<number> {
    const attempts = await this.codes.sum('attempts', {
      userId,
      createdAt: MoreThan(new Date(Date.now() - DAY_MS)),
    });
    return (attempts ?? 0) >= DAILY_ATTEMPTS_BEFORE_SLOWDOWN
      ? SLOW_COOLDOWN_MS
      : COOLDOWN_MS;
  }

  private hash(code: string): string {
    return createHmac('sha256', this.secret).update(code).digest('hex');
  }

  private matches(code: string, expected: string): boolean {
    const actual = Buffer.from(this.hash(code), 'hex');
    return timingSafeEqual(actual, Buffer.from(expected, 'hex'));
  }

  private message(user: User, purpose: AccountCodePurpose, code: string) {
    const greeting = mailGreeting(user.name);
    const highlighted = `    ${code}`;
    if (purpose === AccountCodePurpose.Verify) {
      return {
        to: user.email,
        subject: `${this.appName}: código de verificación de su cuenta`,
        text: [
          greeting,
          '',
          `Le damos la bienvenida a ${this.appName}. Para confirmar su dirección de correo electrónico y concluir su registro, ingrese el siguiente código de verificación en la aplicación:`,
          '',
          highlighted,
          '',
          'El código tiene una vigencia de 30 minutos y es de un solo uso.',
          '',
          'Si usted no realizó este registro, haga caso omiso de este mensaje.',
        ].join('\n'),
      };
    }
    if (purpose === AccountCodePurpose.Invite) {
      return {
        to: user.email,
        subject: `${this.appName}: activación de su cuenta`,
        text: [
          greeting,
          '',
          `Su óptica le ha asignado una cuenta en ${this.appName}. Para activarla y definir su contraseña, abra la aplicación, seleccione "¿Olvidaste tu contraseña?" y después "Ya tengo un código", e ingrese el siguiente código de activación:`,
          '',
          highlighted,
          '',
          'El código tiene una vigencia de 72 horas y es de un solo uso.',
          '',
          'Si usted no esperaba este mensaje, haga caso omiso de él.',
        ].join('\n'),
      };
    }
    return {
      to: user.email,
      subject: `${this.appName}: código para restablecer su contraseña`,
      text: [
        greeting,
        '',
        `Recibimos una solicitud para restablecer la contraseña de su cuenta de ${this.appName}. Para continuar, ingrese el siguiente código en la aplicación:`,
        '',
        highlighted,
        '',
        'El código tiene una vigencia de 15 minutos y es de un solo uso.',
        '',
        'Si usted no realizó esta solicitud, haga caso omiso de este mensaje: su contraseña no será modificada.',
      ].join('\n'),
    };
  }
}
