import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { DataSource, EntityManager, Not } from 'typeorm';
import { AccountCode } from '../auth/account-code.entity';
import { DeviceCredential } from '../auth/device-credential.entity';
import { BillingService } from '../billing/billing.service';
import { BCRYPT_ROUNDS } from '../common/passwords';
import { UserNotification } from '../inbox/user-notification.entity';
import { MailQueueService } from '../mail/mail-queue.service';
import { mailGreeting } from '../mail/mail-template';
import { Optica } from '../opticas/optica.entity';
import { User, UserRole } from '../users/user.entity';

export interface AccountDeletionResult {
  /** `true` cuando quien se fue era el único dueño y la óptica quedó cerrada. */
  closedOptica: boolean;
}

const DELETED_EMAIL_DOMAIN = 'cuenta-eliminada.invalid';

/** Días que tiene la plataforma para borrar los datos de una óptica cerrada. */
export const CLOSURE_PURGE_DAYS = 30;

@Injectable()
export class AccountDeletionService {
  private readonly appName: string;

  constructor(
    private readonly dataSource: DataSource,
    private readonly billing: BillingService,
    private readonly mailQueue: MailQueueService,
    config: ConfigService,
  ) {
    this.appName = config.get<string>('APP_NAME', 'Nítido');
  }

  async delete(
    userId: number,
    password: string,
  ): Promise<AccountDeletionResult> {
    const users = this.dataSource.getRepository(User);
    const user = await users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .leftJoinAndSelect('user.optica', 'optica')
      .where('user.id = :id', { id: userId })
      .getOneOrFail();
    if (user.role === UserRole.Admin) {
      throw new BadRequestException(
        'La cuenta de administración de la plataforma no se elimina desde aquí.',
      );
    }
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      throw new BadRequestException({
        message: 'La contraseña no es correcta',
        code: 'WRONG_PASSWORD',
      });
    }

    const { name, email } = user;
    const closesOptica =
      user.role === UserRole.Owner &&
      user.opticaId !== null &&
      !(await users.existsBy({
        id: Not(user.id),
        opticaId: user.opticaId,
        role: UserRole.Owner,
        active: true,
        approved: true,
      }));
    // Antes de cerrar: si el cobro no se puede cancelar, la óptica no debe quedar cerrada
    // y con la tarjeta activa.
    if (closesOptica) await this.billing.cancel(user.opticaId as number);

    const unusablePassword = await bcrypt.hash(
      randomBytes(32).toString('hex'),
      BCRYPT_ROUNDS,
    );
    await this.dataSource.transaction(async (manager) => {
      if (user.role === UserRole.Customer) {
        await manager.delete(User, { id: user.id });
        return;
      }
      await this.anonymize(manager, user.id, unusablePassword);
      if (closesOptica) {
        const opticaId = user.opticaId as number;
        await manager.update(
          Optica,
          { id: opticaId },
          { active: false, closedAt: new Date() },
        );
        await manager.increment(User, { opticaId }, 'sessionVersion', 1);
      }
    });

    await this.mailQueue.enqueue({
      to: email,
      subject: `${this.appName}: su cuenta fue eliminada`,
      text: [
        mailGreeting(name),
        '',
        `Le confirmamos que su cuenta de ${this.appName} fue eliminada a petición suya y ya no es posible iniciar sesión con ella.`,
        ...(closesOptica
          ? [
              '',
              `Como era la única cuenta de dueño, ${user.optica?.name ?? 'la óptica'} quedó cerrada: su personal ya no tiene acceso y se canceló la renovación del plan. Los datos de la óptica se eliminarán en un máximo de ${CLOSURE_PURGE_DAYS} días naturales.`,
            ]
          : []),
        '',
        'Si usted no hizo esta solicitud, responda a este correo cuanto antes.',
      ].join('\n'),
    });
    if (closesOptica) await this.tellPlatform(user.optica as Optica);
    return { closedOptica: closesOptica };
  }

  /**
   * El nombre se conserva: sigue firmando los exámenes, ventas y consentimientos que
   * registró, que son parte del expediente de la óptica.
   */
  private async anonymize(
    manager: EntityManager,
    userId: number,
    passwordHash: string,
  ): Promise<void> {
    await manager.update(
      User,
      { id: userId },
      {
        email: `eliminada-${userId}@${DELETED_EMAIL_DOMAIN}`,
        phone: null,
        passwordHash,
        active: false,
        emailVerifiedAt: null,
      },
    );
    await manager.increment(User, { id: userId }, 'sessionVersion', 1);
    await manager.delete(DeviceCredential, { userId });
    await manager.delete(AccountCode, { userId });
    await manager.delete(UserNotification, { userId });
  }

  private async tellPlatform(optica: Optica): Promise<void> {
    const admins = await this.dataSource.getRepository(User).find({
      where: { role: UserRole.Admin, active: true },
      select: { email: true, name: true },
    });
    for (const admin of admins) {
      await this.mailQueue.enqueue({
        to: admin.email,
        subject: `${this.appName}: ${optica.name} cerró su cuenta`,
        text: [
          mailGreeting(admin.name),
          '',
          `El dueño de ${optica.name} (óptica ${optica.id}) eliminó su cuenta desde el sistema y la óptica quedó cerrada.`,
          '',
          `Hay que eliminar sus datos en un máximo de ${CLOSURE_PURGE_DAYS} días naturales y anotarlo en la bitácora.`,
        ].join('\n'),
      });
    }
  }
}
