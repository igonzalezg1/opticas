import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import { Branch } from '../branches/branch.entity';
import type { AuthUser } from '../common/auth';
import { localDate } from '../common/dates';
import { ProspectsService } from '../crm/prospects.service';
import { FollowUp } from '../crm/follow-up.entity';
import { Message } from '../notifications/message.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { Optica } from '../opticas/optica.entity';
import { User } from '../users/user.entity';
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
  ) {}

  async listForCustomer(
    userId: number,
    code: string,
    after?: number,
  ): Promise<ChatMessage[]> {
    const reservation = await this.reservations.findOfCustomer(userId, code);
    return this.read(reservation, 'customer', after);
  }

  async listForStaff(
    user: AuthUser,
    id: number,
    after?: number,
  ): Promise<ChatMessage[]> {
    const reservation = await this.reservations.findOwned(user, id);
    return this.read(reservation, 'optica', after);
  }

  async sendAsCustomer(
    userId: number,
    code: string,
    body: string,
  ): Promise<ChatMessage> {
    const reservation = await this.reservations.findOfCustomer(userId, code);
    this.assertWritable(reservation);
    const saved = await this.save(reservation, 'customer', userId, body);
    await this.keepFollowUpPending(reservation);
    return (await this.views(reservation, 'customer', [saved]))[0];
  }

  async sendAsStaff(
    user: AuthUser,
    id: number,
    body: string,
  ): Promise<ChatMessage> {
    const reservation = await this.reservations.findOwned(user, id);
    this.assertWritable(reservation);
    const saved = await this.save(reservation, 'optica', user.id, body);
    await this.warnCustomer(reservation);
    return (await this.views(reservation, 'optica', [saved]))[0];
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
    reservation: Reservation,
    sender: MessageSender,
    senderUserId: number,
    body: string,
  ): Promise<ReservationMessage> {
    return this.messages.save(
      this.messages.create({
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
    }
    return this.views(reservation, viewer, rows);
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
