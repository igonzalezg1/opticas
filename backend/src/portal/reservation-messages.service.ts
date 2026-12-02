import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, MoreThan, Repository } from 'typeorm';
import { Branch } from '../branches/branch.entity';
import type { AuthUser } from '../common/auth';
import { localDate } from '../common/dates';
import { ProspectsService } from '../crm/prospects.service';
import { FollowUp } from '../crm/follow-up.entity';
import { InboxService, preview } from '../inbox/inbox.service';
import { Message } from '../notifications/message.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { Optica } from '../opticas/optica.entity';
import type { Audience } from '../realtime/events';
import { RealtimeService } from '../realtime/realtime.service';
import { User, UserRole } from '../users/user.entity';
import {
  MessageSender,
  ReservationMessage,
} from './reservation-message.entity';
import { ACTIVE_RESERVATION_STATUSES, Reservation } from './reservation.entity';
import { ReservationsService } from './reservations.service';

const PAGE_SIZE = 200;
const CHAT_GRACE_MS = 7 * 24 * 3_600_000;
const NOTICE_EVERY_MS = 30 * 60_000;
const NOTICE_TYPE = 'reservation_chat';
const CHAT_NOTIFICATION = 'reservation.message';

export interface ChatMessage {
  id: number;
  sender: MessageSender;
  senderName: string;
  body: string;
  readAt: Date | null;
  createdAt: Date;
}

@Injectable()
export class ReservationMessagesService {
  constructor(
    @InjectRepository(ReservationMessage)
    private readonly messages: Repository<ReservationMessage>,
    @InjectRepository(Message) private readonly notices: Repository<Message>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(FollowUp)
    private readonly followUps: Repository<FollowUp>,
    private readonly reservations: ReservationsService,
    private readonly notifications: NotificationsService,
    private readonly prospects: ProspectsService,
    private readonly inbox: InboxService,
    private readonly realtime: RealtimeService,
  ) {}

  async listForCustomer(
    userId: number,
    code: string,
    after?: number,
  ): Promise<ChatMessage[]> {
    const reservation = await this.reservations.findOfCustomer(userId, code);
    return this.read(reservation, 'customer', userId, after);
  }

  async listForStaff(
    user: AuthUser,
    id: number,
    after?: number,
  ): Promise<ChatMessage[]> {
    const reservation = await this.reservations.findOwned(user, id);
    return this.read(reservation, 'optica', user.id, after);
  }

  async sendAsCustomer(
    userId: number,
    code: string,
    body: string,
  ): Promise<ChatMessage> {
    const reservation = await this.reservations.findOfCustomer(userId, code);
    this.assertWritable(reservation);
    const saved = await this.messages.manager.transaction(async (manager) => {
      const message = await this.save(
        manager,
        reservation,
        'customer',
        userId,
        body,
      );
      await this.inbox.notifyStaff(
        manager,
        {
          opticaId: reservation.opticaId,
          branchId: reservation.branchId,
          roles: [UserRole.Owner, UserRole.Seller],
        },
        {
          type: CHAT_NOTIFICATION,
          title: `Mensaje nuevo en ${reservation.code}`,
          body: `${reservation.customerName}: ${preview(message.body)}`,
          refType: 'reservation',
          refId: reservation.id,
          data: { code: reservation.code, branchId: reservation.branchId },
          dedupeKey: `chat:${reservation.id}`,
        },
      );
      return message;
    });
    await this.keepFollowUpPending(reservation);
    await this.publish(reservation, saved);
    return (await this.views(reservation, 'customer', [saved]))[0];
  }

  async sendAsStaff(
    user: AuthUser,
    id: number,
    body: string,
  ): Promise<ChatMessage> {
    const reservation = await this.reservations.findOwned(user, id);
    this.assertWritable(reservation);
    const optica = await this.opticas.findOneByOrFail({
      id: reservation.opticaId,
    });
    const saved = await this.messages.manager.transaction(async (manager) => {
      const message = await this.save(
        manager,
        reservation,
        'optica',
        user.id,
        body,
      );
      if (reservation.customerUserId) {
        await this.inbox.notify(manager, {
          userIds: [reservation.customerUserId],
          opticaId: reservation.opticaId,
          type: CHAT_NOTIFICATION,
          title: `${optica.name} te escribió`,
          body: `Sobre tu apartado ${reservation.code}: ${preview(message.body)}`,
          refType: 'reservation',
          refId: reservation.id,
          data: { code: reservation.code, branchId: reservation.branchId },
          dedupeKey: `chat:${reservation.id}`,
        });
      }
      return message;
    });
    await this.warnCustomer(reservation);
    await this.publish(reservation, saved);
    return (await this.views(reservation, 'optica', [saved]))[0];
  }

  /** Cada parte recibe el mensaje como lo ve en sus rutas: el cliente, con el nombre de la óptica. */
  private async publish(
    reservation: Reservation,
    message: ReservationMessage,
  ): Promise<void> {
    const [forCustomer] = await this.views(reservation, 'customer', [message]);
    const [forStaff] = await this.views(reservation, 'optica', [message]);
    const base = { reservationId: reservation.id, code: reservation.code };
    if (reservation.customerUserId) {
      this.realtime.publish({
        type: 'chat.message',
        data: { ...base, message: forCustomer },
        audience: { kind: 'user', userId: reservation.customerUserId },
      });
    }
    this.realtime.publish({
      type: 'chat.message',
      data: { ...base, message: forStaff },
      audience: {
        kind: 'optica',
        opticaId: reservation.opticaId,
        branchId: reservation.branchId,
      },
    });
  }

  /** Se escribe mientras el apartado esté activo y hasta 7 días después de resuelto. */
  private assertWritable(reservation: Reservation): void {
    const now = Date.now();
    const active = ACTIVE_RESERVATION_STATUSES.includes(reservation.status);
    const closedAt = active
      ? reservation.expiresAt.getTime() <= now
        ? reservation.expiresAt
        : null
      : (reservation.resolvedAt ?? reservation.expiresAt);
    if (closedAt && now - closedAt.getTime() > CHAT_GRACE_MS) {
      throw new ConflictException({
        message: 'Este chat ya está cerrado.',
        code: 'CHAT_CLOSED',
      });
    }
  }

  private save(
    manager: EntityManager,
    reservation: Reservation,
    sender: MessageSender,
    senderUserId: number,
    body: string,
  ): Promise<ReservationMessage> {
    return manager.save(
      manager.create(ReservationMessage, {
        reservationId: reservation.id,
        opticaId: reservation.opticaId,
        sender,
        senderUserId,
        body: body.trim(),
        readAt: null,
      }),
    );
  }

  /** Lee desde `after` (o los últimos) y marca como leídos los de la otra parte. */
  private async read(
    reservation: Reservation,
    viewer: MessageSender,
    viewerUserId: number,
    after?: number,
  ): Promise<ChatMessage[]> {
    const builder = this.messages
      .createQueryBuilder('m')
      .where('m.reservationId = :id', { id: reservation.id })
      .take(PAGE_SIZE);
    if (after === undefined) builder.orderBy('m.id', 'DESC');
    else builder.andWhere('m.id > :after', { after }).orderBy('m.id', 'ASC');
    const found = await builder.getMany();
    const rows = after === undefined ? found.reverse() : found;

    const unread = rows.filter((row) => row.sender !== viewer && !row.readAt);
    if (unread.length) {
      const readAt = new Date();
      await this.messages.update(
        { id: In(unread.map((row) => row.id)) },
        { readAt },
      );
      for (const row of unread) row.readAt = readAt;
      this.announceRead(reservation, viewer, unread);
    }
    await this.inbox.markReadByRef(
      viewerUserId,
      CHAT_NOTIFICATION,
      'reservation',
      reservation.id,
    );
    return this.views(reservation, viewer, rows);
  }

  private announceRead(
    reservation: Reservation,
    reader: MessageSender,
    read: ReservationMessage[],
  ): void {
    const audience: Audience | null =
      reader === 'customer'
        ? {
            kind: 'optica',
            opticaId: reservation.opticaId,
            branchId: reservation.branchId,
          }
        : reservation.customerUserId
          ? { kind: 'user', userId: reservation.customerUserId }
          : null;
    if (!audience) return;
    this.realtime.publish({
      type: 'chat.read',
      data: {
        reservationId: reservation.id,
        code: reservation.code,
        reader,
        upToId: Math.max(...read.map((row) => row.id)),
      },
      audience,
    });
  }

  private async views(
    reservation: Reservation,
    viewer: MessageSender,
    rows: ReservationMessage[],
  ): Promise<ChatMessage[]> {
    const staffIds = [
      ...new Set(
        rows
          .filter((row) => row.sender === 'optica')
          .map((row) => row.senderUserId),
      ),
    ];
    const staff =
      viewer === 'optica' && staffIds.length
        ? await this.users.findBy({ id: In(staffIds) })
        : [];
    const names = new Map(staff.map((member) => [member.id, member.name]));
    const opticaName =
      viewer === 'customer'
        ? (
            await this.opticas.findOneOrFail({
              where: { id: reservation.opticaId },
              select: { id: true, name: true },
            })
          ).name
        : '';
    return rows.map((row) => ({
      id: row.id,
      sender: row.sender,
      senderName:
        row.sender === 'customer'
          ? reservation.customerName
          : viewer === 'customer'
            ? opticaName
            : (names.get(row.senderUserId) ?? ''),
      body: row.body,
      readAt: row.readAt,
      createdAt: row.createdAt,
    }));
  }

  /** Si el seguimiento ya se cerró, vuelve a abrirse para que la óptica vea que hay respuesta. */
  private async keepFollowUpPending(reservation: Reservation): Promise<void> {
    const active =
      ACTIVE_RESERVATION_STATUSES.includes(reservation.status) &&
      reservation.expiresAt.getTime() > Date.now();
    if (!active || !reservation.patientId) return;
    const pending = await this.followUps.existsBy({
      opticaId: reservation.opticaId,
      refType: 'reservation',
      refId: reservation.id,
      status: 'pending',
    });
    if (pending) return;
    const branch = await this.branches.findOneByOrFail({
      id: reservation.branchId,
    });
    await this.prospects.scheduleFollowUp(this.followUps.manager, {
      opticaId: reservation.opticaId,
      branchId: reservation.branchId,
      patientId: reservation.patientId,
      type: 'reservation',
      dueOn: localDate(new Date(), branch.timezone),
      note: `Apartado ${reservation.code}: mensaje del cliente`,
      refType: 'reservation',
      refId: reservation.id,
    });
  }

  /** Un aviso cada 30 minutos por apartado, para no saturar a quien apartó. */
  private async warnCustomer(reservation: Reservation): Promise<void> {
    const recent = await this.notices.existsBy({
      refType: NOTICE_TYPE,
      refId: reservation.id,
      createdAt: MoreThan(new Date(Date.now() - NOTICE_EVERY_MS)),
    });
    if (recent) return;
    const optica = await this.opticas.findOneByOrFail({
      id: reservation.opticaId,
    });
    const body = `${optica.name}: tienes un mensaje nuevo sobre tu apartado ${reservation.code}. Entra a tu cuenta para leerlo y responder.`;
    await this.notifications.send({
      opticaId: reservation.opticaId,
      channel: 'whatsapp',
      to: reservation.customerPhone,
      body,
      refType: NOTICE_TYPE,
      refId: reservation.id,
    });
    if (reservation.customerEmail) {
      await this.notifications.send({
        opticaId: reservation.opticaId,
        channel: 'email',
        to: reservation.customerEmail,
        body,
        refType: NOTICE_TYPE,
        refId: reservation.id,
      });
    }
  }
}
