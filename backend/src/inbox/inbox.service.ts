import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, LessThan, Repository } from 'typeorm';
import { Page, pageOf, toPage } from '../common/pagination';
import { mailGreeting } from '../mail/mail-template';
import { MailQueueService } from '../mail/mail-queue.service';
import type { NotificationData } from '../realtime/events';
import { RealtimeService } from '../realtime/realtime.service';
import { User, UserRole } from '../users/user.entity';
import type { NotificationQueryDto } from './inbox.dto';
import { UserNotification } from './user-notification.entity';

const KEEP_READ_DAYS = 90;

export interface NotifyInput {
  userIds: number[];
  opticaId: number | null;
  type: string;
  title: string;
  body: string;
  refType?: string | null;
  refId?: number | null;
  data?: Record<string, unknown> | null;
  /** Si el destinatario ya tiene una sin leer con esta clave, se actualiza en vez de crear otra. */
  dedupeKey?: string;
  /** También por correo. Con `dedupeKey` solo sale al crearse, no al actualizar la que sigue sin leer. */
  mail?: boolean;
}

export interface StaffRecipients {
  opticaId: number;
  /** Sucursal del hecho: el personal con sucursal fija solo recibe lo de la suya. */
  branchId?: number | null;
  roles: UserRole[];
  exceptUserId?: number | null;
}

const toView = (row: UserNotification): NotificationData => ({
  id: row.id,
  type: row.type,
  title: row.title,
  body: row.body,
  refType: row.refType,
  refId: row.refId,
  data: row.data,
  readAt: row.readAt,
  createdAt: row.createdAt,
});

/** Texto corto para los avisos: sin saltos de línea y con un tope. */
export const preview = (text: string, max = 140): string => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

/** La campanita: notificaciones dentro de la aplicación, una fila por destinatario. */
@Injectable()
export class InboxService {
  private readonly logger = new Logger(InboxService.name);

  constructor(
    @InjectRepository(UserNotification)
    private readonly notifications: Repository<UserNotification>,
    private readonly realtime: RealtimeService,
    private readonly mailQueue: MailQueueService,
  ) {}

  /** Personal que debe enterarse de un hecho de su óptica, sin el autor de la acción. */
  async staffIds(
    manager: EntityManager,
    recipients: StaffRecipients,
  ): Promise<number[]> {
    const builder = manager
      .createQueryBuilder(User, 'user')
      .select('user.id', 'id')
      .where('user.opticaId = :opticaId', { opticaId: recipients.opticaId })
      .andWhere('user.role IN (:...roles)', { roles: recipients.roles })
      .andWhere(
        'user.active = true AND user.approved = true AND user.emailVerifiedAt IS NOT NULL',
      );
    if (recipients.branchId != null) {
      builder.andWhere('(user.branchId IS NULL OR user.branchId = :branchId)', {
        branchId: recipients.branchId,
      });
    }
    if (recipients.exceptUserId != null) {
      builder.andWhere('user.id <> :except', {
        except: recipients.exceptUserId,
      });
    }
    const rows = await builder.getRawMany<{ id: number }>();
    return rows.map((row) => row.id);
  }

  async notifyStaff(
    manager: EntityManager,
    recipients: StaffRecipients,
    input: Omit<NotifyInput, 'userIds' | 'opticaId'>,
  ): Promise<void> {
    await this.notify(manager, {
      ...input,
      userIds: await this.staffIds(manager, recipients),
      opticaId: recipients.opticaId,
    });
  }

  async notifyAdmins(
    manager: EntityManager,
    input: Omit<NotifyInput, 'userIds' | 'opticaId'>,
  ): Promise<void> {
    const admins = await manager.find(User, {
      where: { role: UserRole.Admin, active: true },
      select: { id: true },
    });
    await this.notify(manager, {
      ...input,
      userIds: admins.map((admin) => admin.id),
      opticaId: null,
    });
  }

  /** Crea las filas en la transacción de quien llama; el aviso en vivo sale al confirmar. */
  async notify(manager: EntityManager, input: NotifyInput): Promise<void> {
    const userIds = [...new Set(input.userIds)];
    if (!userIds.length) return;
    const shared: unknown[] = [
      input.opticaId,
      input.type,
      input.title.slice(0, 160),
      input.body.slice(0, 500),
      input.refType ?? null,
      input.refId ?? null,
      input.data ? JSON.stringify(input.data) : null,
      input.dedupeKey ?? null,
    ];
    const rows = userIds.map(
      (_, index) =>
        `($${shared.length + index + 1}, $1, $2, $3, $4, $5, $6, $7::jsonb, $8, now())`,
    );
    const saved = await manager.query<
      (UserNotification & { inserted: boolean })[]
    >(
      `INSERT INTO user_notifications
         ("userId", "opticaId", "type", "title", "body", "refType", "refId", "data", "dedupeKey", "createdAt")
       VALUES ${rows.join(', ')}
       ON CONFLICT ("userId", "dedupeKey") WHERE "readAt" IS NULL AND "dedupeKey" IS NOT NULL
       DO UPDATE SET "title" = EXCLUDED."title", "body" = EXCLUDED."body",
         "data" = EXCLUDED."data", "createdAt" = now()
       RETURNING *, (xmax = 0) AS "inserted"`,
      [...shared, ...userIds],
    );

    this.realtime.afterCommit(manager, async () => {
      const counts = await this.unreadCounts(userIds);
      for (const row of saved) {
        this.realtime.publish({
          type: 'notification.created',
          data: { notification: toView(row) },
          audience: { kind: 'user', userId: row.userId },
        });
      }
      for (const userId of userIds) {
        this.realtime.publish({
          type: 'notification.count',
          data: { unread: counts.get(userId) ?? 0 },
          audience: { kind: 'user', userId },
        });
      }
      if (input.mail) {
        await this.mailTo(
          saved.filter((row) => row.inserted).map((row) => row.userId),
          input,
        );
      }
    });
  }

  private async mailTo(userIds: number[], input: NotifyInput): Promise<void> {
    if (!userIds.length) return;
    try {
      const recipients = await this.notifications.manager.find(User, {
        where: { id: In(userIds), active: true },
        select: { id: true, name: true, email: true, emailVerifiedAt: true },
      });
      for (const recipient of recipients) {
        if (!recipient.emailVerifiedAt) continue;
        await this.mailQueue.enqueue({
          to: recipient.email,
          subject: input.title,
          text: [
            mailGreeting(recipient.name),
            '',
            input.body,
            '',
            'Para ver el detalle, entra a tu cuenta.',
          ].join('\n'),
        });
      }
    } catch (err) {
      this.logger.warn(
        `No se pudo encolar el correo del aviso: ${String(err)}`,
      );
    }
  }

  async list(
    userId: number,
    query: NotificationQueryDto,
  ): Promise<Page<NotificationData>> {
    const { skip, limit } = pageOf(query);
    const [rows, total] = await this.notifications.findAndCount({
      where: { userId, ...(query.unread ? { readAt: IsNull() } : {}) },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip,
      take: limit,
    });
    return toPage(rows.map(toView), total, query);
  }

  unreadCount(userId: number): Promise<number> {
    return this.notifications.countBy({ userId, readAt: IsNull() });
  }

  async markRead(
    userId: number,
    id: number,
  ): Promise<{ id: number; readAt: Date; unread: number }> {
    const found = await this.notifications.findOneBy({ id, userId });
    if (!found) throw new NotFoundException('Notificación no encontrada');
    const readAt = found.readAt ?? new Date();
    if (!found.readAt) {
      await this.notifications.update({ id, userId }, { readAt });
    }
    return { id, readAt, unread: await this.publishCount(userId) };
  }

  async markAllRead(userId: number): Promise<{ unread: number }> {
    await this.notifications.update(
      { userId, readAt: IsNull() },
      { readAt: new Date() },
    );
    return { unread: await this.publishCount(userId) };
  }

  /** Marca como leídas las sin leer de ese usuario ligadas a un registro (p. ej. el chat que abrió). */
  async markReadByRef(
    userId: number,
    type: string,
    refType: string,
    refId: number,
  ): Promise<void> {
    const result = await this.notifications.update(
      { userId, type, refType, refId, readAt: IsNull() },
      { readAt: new Date() },
    );
    if (result.affected) await this.publishCount(userId);
  }

  async purgeOld(): Promise<void> {
    await this.notifications.delete({
      readAt: LessThan(new Date(Date.now() - KEEP_READ_DAYS * 86_400_000)),
    });
  }

  private async publishCount(userId: number): Promise<number> {
    const unread = await this.unreadCount(userId);
    this.realtime.publish({
      type: 'notification.count',
      data: { unread },
      audience: { kind: 'user', userId },
    });
    return unread;
  }

  private async unreadCounts(userIds: number[]): Promise<Map<number, number>> {
    const rows = await this.notifications
      .createQueryBuilder('n')
      .select('n.userId', 'userId')
      .addSelect('COUNT(*)', 'total')
      .where({ userId: In(userIds), readAt: IsNull() })
      .groupBy('n.userId')
      .getRawMany<{ userId: number; total: string }>();
    return new Map(rows.map((row) => [row.userId, Number(row.total)]));
  }
}
