import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'node:crypto';
import {
  Brackets,
  EntityManager,
  In,
  MoreThan,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import {
  ACTIVE_PICKUP_STATUSES,
  cancelPickups,
  ChangedPickup,
} from '../appointments/pickup';
import { Appointment } from '../appointments/appointment.entity';
import { Branch } from '../branches/branch.entity';
import type { AuthUser } from '../common/auth';
import { localDate } from '../common/dates';
import { normalizePhone } from '../common/mexico';
import { opticaOf } from '../common/optica-staff';
import { Page, pageOf, toPage } from '../common/pagination';
import { ProspectsService } from '../crm/prospects.service';
import { FilesService } from '../files/files.service';
import { InboxService, NotifyInput } from '../inbox/inbox.service';
import { likePattern } from '../inventory/like';
import { Product } from '../inventory/product.entity';
import { StockService } from '../inventory/stock.service';
import { imageUrl } from '../media/media.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Optica } from '../opticas/optica.entity';
import { announceAppointment, announceReservation } from '../realtime/announce';
import { RealtimeService } from '../realtime/realtime.service';
import { RealtimeTicketsService } from '../realtime/realtime-tickets.service';
import { User, UserRole } from '../users/user.entity';
import { CreateReservationDto } from './dto/portal.dto';
import {
  ExtendReservationDto,
  RejectReservationDto,
  ReservationListQueryDto,
} from './dto/staff.dto';
import {
  MessageSender,
  ReservationMessage,
} from './reservation-message.entity';
import {
  ACTIVE_RESERVATION_STATUSES,
  Reservation,
  ReservationStatus,
} from './reservation.entity';
import {
  publicBranch,
  PublicBranch,
  PublicCatalogService,
} from './public-catalog.service';

const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const EXPIRE_BATCH = 200;
const EXPIRE_EVERY_MS = 5 * 60_000;
const SOON_HOURS = 12;
const REFERENCE_TYPE = 'reservation';
const LAST_MESSAGE_CHARS = 120;
const FRONT_DESK = [UserRole.Owner, UserRole.Seller];

export const newReservationCode = (): string =>
  `AP-${Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')}`;

export interface LastMessage {
  sender: MessageSender;
  body: string;
  createdAt: Date;
}

export interface PickupAppointment {
  id: number;
  startsAt: Date;
  endsAt: Date;
  status: Appointment['status'];
}

interface ReservationExtras {
  unreadMessages: number;
  lastMessage: LastMessage | null;
  appointment: PickupAppointment | null;
}

export interface PublicReservation extends ReservationExtras {
  code: string;
  status: ReservationStatus;
  quantity: number;
  price: number;
  customerName: string;
  note: string | null;
  expiresAt: Date;
  confirmedAt: Date | null;
  createdAt: Date;
  product: {
    id: number;
    name: string;
    brand: string | null;
    model: string | null;
    images: { id: string; url: string }[];
  };
  optica: { slug: string; name: string };
  branch: PublicBranch & { timezone: string };
}

export interface StaffReservation extends ReservationExtras {
  id: number;
  code: string;
  status: ReservationStatus;
  quantity: number;
  price: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  customer: {
    userId: number | null;
    name: string;
    phone: string;
    email: string | null;
  };
  note: string | null;
  expiresAt: Date;
  confirmedAt: Date | null;
  resolvedAt: Date | null;
  rejectReason: string | null;
  patientId: number | null;
  saleId: number | null;
  createdAt: Date;
  product: {
    id: number;
    name: string;
    brand: string | null;
    model: string | null;
    sku: string | null;
    images: { id: string; url: string }[];
  };
  branch: { id: number; name: string };
}

export interface StaffReservationDetail extends StaffReservation {
  whatsappLink: string;
}

export interface ReservationSummary {
  counts: Record<ReservationStatus, number>;
  expiringSoon: number;
  unreadMessages: number;
}

const isActive = (status: ReservationStatus) =>
  ACTIVE_RESERVATION_STATUSES.includes(status);

const effectiveStatus = (
  reservation: Reservation,
  now: Date,
): ReservationStatus =>
  isActive(reservation.status) && reservation.expiresAt <= now
    ? 'expired'
    : reservation.status;

type ExpiredRow = Pick<
  Reservation,
  | 'id'
  | 'opticaId'
  | 'branchId'
  | 'productId'
  | 'quantity'
  | 'code'
  | 'customerUserId'
  | 'customerName'
>;

const closedError = () =>
  new ConflictException({
    message: 'Este apartado ya no está activo.',
    code: 'RESERVATION_CLOSED',
  });

@Injectable()
export class ReservationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReservationsService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(Reservation)
    private readonly reservations: Repository<Reservation>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(ReservationMessage)
    private readonly messages: Repository<ReservationMessage>,
    @InjectRepository(Appointment)
    private readonly appointments: Repository<Appointment>,
    private readonly stock: StockService,
    private readonly prospects: ProspectsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly inbox: InboxService,
    private readonly files: FilesService,
    private readonly tickets: RealtimeTicketsService,
    private readonly catalog: PublicCatalogService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => {
      void this.runMaintenance();
    }, EXPIRE_EVERY_MS);
    this.timer.unref();
  }

  /** Tarea periódica; cada paso es seguro con dos instancias a la vez. */
  async runMaintenance(): Promise<void> {
    const steps: [string, () => Promise<unknown>][] = [
      ['vencer los apartados', () => this.expireDue()],
      ['avisar los apartados por vencer', () => this.notifyExpiringSoon()],
      ['limpiar notificaciones', () => this.inbox.purgeOld()],
      ['limpiar archivos sin uso', () => this.files.purgeOrphans()],
      ['limpiar boletos de tiempo real', () => this.tickets.purgeExpired()],
    ];
    for (const [label, step] of steps) {
      await step().catch((error: unknown) =>
        this.logger.error(`No se pudo ${label}: ${String(error)}`),
      );
    }
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /**
   * Pasa a `expired` los apartados activos ya vencidos y libera su pieza. El UPDATE bloquea
   * las filas (`SKIP LOCKED`), así que dos instancias a la vez nunca liberan dos veces.
   */
  async expireDue(): Promise<number> {
    let total = 0;
    for (;;) {
      const batch = await this.stock.transaction(async (manager) => {
        const result = await manager
          .createQueryBuilder()
          .update(Reservation)
          .set({ status: 'expired', resolvedAt: () => 'now()' })
          .where(
            `id IN (SELECT id FROM reservations WHERE status IN ('pending', 'confirmed') AND "expiresAt" <= now() ORDER BY id LIMIT ${EXPIRE_BATCH} FOR UPDATE SKIP LOCKED)`,
          )
          .returning([
            'id',
            'opticaId',
            'branchId',
            'productId',
            'quantity',
            'code',
            'customerUserId',
            'customerName',
          ])
          .execute();
        const rows = result.raw as ExpiredRow[];
        for (const row of rows) {
          await this.releaseStock(manager, row, 'Apartado vencido');
        }
        const pickups = await cancelPickups(
          manager,
          rows.map((row) => row.id),
        );
        await this.onExpired(manager, rows, pickups);
        return rows.length;
      });
      total += batch;
      if (batch < EXPIRE_BATCH) return total;
    }
  }

  private async onExpired(
    manager: EntityManager,
    rows: ExpiredRow[],
    pickups: ChangedPickup[],
  ): Promise<void> {
    if (!rows.length) return;
    const products = new Map(
      (
        await manager.find(Product, {
          where: { id: In(rows.map((row) => row.productId)) },
          select: { id: true, name: true },
        })
      ).map((product) => [product.id, product.name]),
    );
    const staffByBranch = new Map<string, Promise<number[]>>();
    const staffOf = (row: ExpiredRow) => {
      const key = `${row.opticaId}:${row.branchId}`;
      let staff = staffByBranch.get(key);
      if (!staff) {
        staff = this.inbox.staffIds(manager, {
          opticaId: row.opticaId,
          branchId: row.branchId,
          roles: FRONT_DESK,
        });
        staffByBranch.set(key, staff);
      }
      return staff;
    };
    for (const row of rows) {
      announceReservation(this.realtime, manager, row, 'expired');
      const productName = products.get(row.productId) ?? 'el producto';
      const ref = {
        refType: REFERENCE_TYPE,
        refId: row.id,
        data: { code: row.code, branchId: row.branchId },
      };
      await this.notifyCustomer(manager, row, {
        ...ref,
        type: 'reservation.expired',
        title: 'Apartado vencido',
        body: `Tu apartado ${row.code} de ${productName} venció sin recogerse y la pieza se liberó.`,
      });
      await this.inbox.notify(manager, {
        ...ref,
        userIds: await staffOf(row),
        opticaId: row.opticaId,
        type: 'reservation.expired',
        title: `Apartado vencido ${row.code}`,
        body: `El apartado ${row.code} de ${row.customerName} (${productName}) venció sin recogerse.`,
      });
    }
    for (const pickup of pickups) {
      announceAppointment(this.realtime, manager, pickup);
    }
  }

  /** Avisa una sola vez, a quien apartó, que le quedan menos de 12 h. Devuelve cuántos avisos salieron. */
  async notifyExpiringSoon(): Promise<number> {
    let total = 0;
    for (;;) {
      const batch = await this.stock.transaction(async (manager) => {
        const claimed: unknown = await manager.query(
          `UPDATE reservations SET "expiryNoticeAt" = now()
           WHERE id IN (
             SELECT id FROM reservations
             WHERE status IN ('pending', 'confirmed')
               AND "expiresAt" > now()
               AND "expiresAt" <= now() + make_interval(hours => $1)
               AND "expiresAt" - "createdAt" > make_interval(hours => $1)
               AND "expiryNoticeAt" IS NULL
               AND "customerUserId" IS NOT NULL
             ORDER BY id LIMIT $2 FOR UPDATE SKIP LOCKED)
           RETURNING id, code, "opticaId", "branchId", "productId", "customerUserId", "expiresAt"`,
          [SOON_HOURS, EXPIRE_BATCH],
        );
        const rows = (
          Array.isArray(claimed) && Array.isArray(claimed[0])
            ? claimed[0]
            : claimed
        ) as Pick<
          Reservation,
          | 'id'
          | 'code'
          | 'opticaId'
          | 'branchId'
          | 'productId'
          | 'customerUserId'
          | 'expiresAt'
        >[];
        if (!rows.length) return 0;
        const [products, branches] = await Promise.all([
          manager.findBy(Product, { id: In(rows.map((row) => row.productId)) }),
          manager.findBy(Branch, { id: In(rows.map((row) => row.branchId)) }),
        ]);
        for (const row of rows) {
          const productName =
            products.find((item) => item.id === row.productId)?.name ??
            'el producto';
          const branch = branches.find((item) => item.id === row.branchId);
          await this.notifyCustomer(manager, row, {
            type: 'reservation.expiring',
            mail: true,
            title: 'Tu apartado vence pronto',
            body: `Tu apartado ${row.code} de ${productName} vence el ${this.deadline(row.expiresAt, branch?.timezone)}. Pasa por él o agenda tu cita.`,
            refType: REFERENCE_TYPE,
            refId: row.id,
            data: { code: row.code, branchId: row.branchId },
          });
        }
        return rows.length;
      });
      total += batch;
      if (batch < EXPIRE_BATCH) return total;
    }
  }

  private notifyCustomer(
    manager: EntityManager,
    reservation: Pick<Reservation, 'opticaId' | 'customerUserId'>,
    input: Omit<NotifyInput, 'userIds' | 'opticaId'>,
  ): Promise<void> {
    return this.inbox.notify(manager, {
      ...input,
      userIds: reservation.customerUserId ? [reservation.customerUserId] : [],
      opticaId: reservation.opticaId,
    });
  }

  private releaseStock(
    manager: EntityManager,
    reservation: Pick<
      Reservation,
      'id' | 'opticaId' | 'branchId' | 'productId' | 'quantity'
    >,
    note: string,
    userId: number | null = null,
  ) {
    return this.stock.release(manager, {
      opticaId: reservation.opticaId,
      branchId: reservation.branchId,
      productId: reservation.productId,
      quantity: reservation.quantity,
      userId,
      note,
      refType: REFERENCE_TYPE,
      refId: reservation.id,
    });
  }

  /** Cambia el estado solo si sigue activo y vigente; `false` si otro se adelantó. */
  private async transition(
    manager: EntityManager,
    id: number,
    from: ReservationStatus[],
    changes: QueryDeepPartialEntity<Reservation>,
  ): Promise<boolean> {
    const result = await manager
      .createQueryBuilder()
      .update(Reservation)
      .set(changes)
      .where('id = :id AND status IN (:...from) AND "expiresAt" > now()', {
        id,
        from,
      })
      .execute();
    return result.affected === 1;
  }

  private async context(rows: Reservation[]) {
    const [products, branches, opticas] = rows.length
      ? await Promise.all([
          this.products.findBy({ id: In(rows.map((row) => row.productId)) }),
          this.branches.findBy({ id: In(rows.map((row) => row.branchId)) }),
          this.opticas.find({
            where: { id: In(rows.map((row) => row.opticaId)) },
            select: { id: true, slug: true, name: true },
          }),
        ])
      : [[], [], []];
    return {
      product: (row: Reservation) =>
        products.find((item) => item.id === row.productId)!,
      branch: (row: Reservation) =>
        branches.find((item) => item.id === row.branchId)!,
      optica: (row: Reservation) =>
        opticas.find((item) => item.id === row.opticaId)!,
    };
  }

  private async extras(
    ids: number[],
    unreadFrom: MessageSender,
  ): Promise<(id: number) => ReservationExtras> {
    if (!ids.length) {
      return () => ({
        unreadMessages: 0,
        lastMessage: null,
        appointment: null,
      });
    }
    const [unreadRows, lastRows, pickups] = await Promise.all([
      this.messages
        .createQueryBuilder('m')
        .select('m.reservationId', 'reservationId')
        .addSelect('COUNT(*)', 'total')
        .where(
          'm.reservationId IN (:...ids) AND m.sender = :sender AND m.readAt IS NULL',
          { ids, sender: unreadFrom },
        )
        .groupBy('m.reservationId')
        .getRawMany<{ reservationId: number; total: string }>(),
      this.messages
        .createQueryBuilder('m')
        .distinctOn(['m.reservationId'])
        .where('m.reservationId IN (:...ids)', { ids })
        .orderBy('m.reservationId')
        .addOrderBy('m.id', 'DESC')
        .getMany(),
      this.appointments.find({
        where: {
          reservationId: In(ids),
          status: In(ACTIVE_PICKUP_STATUSES),
        },
        order: { startsAt: 'DESC' },
      }),
    ]);
    const unread = new Map(
      unreadRows.map((row) => [row.reservationId, Number(row.total)]),
    );
    const last = new Map(lastRows.map((row) => [row.reservationId, row]));
    const pickup = new Map(pickups.map((row) => [row.reservationId, row]));
    return (id) => {
      const message = last.get(id);
      const appointment = pickup.get(id);
      return {
        unreadMessages: unread.get(id) ?? 0,
        lastMessage: message
          ? {
              sender: message.sender,
              body:
                message.body.length > LAST_MESSAGE_CHARS
                  ? `${message.body.slice(0, LAST_MESSAGE_CHARS - 1)}…`
                  : message.body,
              createdAt: message.createdAt,
            }
          : null,
        appointment: appointment
          ? {
              id: appointment.id,
              startsAt: appointment.startsAt,
              endsAt: appointment.endsAt,
              status: appointment.status,
            }
          : null,
      };
    };
  }

  private async publicViews(rows: Reservation[]): Promise<PublicReservation[]> {
    const [lookup, extras] = await Promise.all([
      this.context(rows),
      this.extras(
        rows.map((row) => row.id),
        'optica',
      ),
    ]);
    const now = new Date();
    return rows.map((row) => {
      const product = lookup.product(row);
      const optica = lookup.optica(row);
      const branch = lookup.branch(row);
      return {
        code: row.code,
        status: effectiveStatus(row, now),
        quantity: row.quantity,
        price: row.price,
        customerName: row.customerName,
        note: row.note,
        expiresAt: row.expiresAt,
        confirmedAt: row.confirmedAt,
        createdAt: row.createdAt,
        product: {
          id: product.id,
          name: product.name,
          brand: product.brand,
          model: product.model,
          images: product.imageIds.map((id) => ({ id, url: imageUrl(id) })),
        },
        optica: { slug: optica.slug, name: optica.name },
        branch: { ...publicBranch(branch), timezone: branch.timezone },
        ...extras(row.id),
      };
    });
  }

  private async staffViews(rows: Reservation[]): Promise<StaffReservation[]> {
    const [lookup, extras] = await Promise.all([
      this.context(rows),
      this.extras(
        rows.map((row) => row.id),
        'customer',
      ),
    ]);
    const now = new Date();
    return rows.map((row) => {
      const product = lookup.product(row);
      return {
        id: row.id,
        code: row.code,
        status: effectiveStatus(row, now),
        quantity: row.quantity,
        price: row.price,
        customerName: row.customerName,
        customerPhone: row.customerPhone,
        customerEmail: row.customerEmail,
        customer: {
          userId: row.customerUserId,
          name: row.customerName,
          phone: row.customerPhone,
          email: row.customerEmail,
        },
        note: row.note,
        expiresAt: row.expiresAt,
        confirmedAt: row.confirmedAt,
        resolvedAt: row.resolvedAt,
        rejectReason: row.rejectReason,
        patientId: row.patientId,
        saleId: row.saleId,
        createdAt: row.createdAt,
        product: {
          id: product.id,
          name: product.name,
          brand: product.brand,
          model: product.model,
          sku: product.sku,
          images: product.imageIds.map((id) => ({ id, url: imageUrl(id) })),
        },
        branch: { id: row.branchId, name: lookup.branch(row).name },
        ...extras(row.id),
      };
    });
  }

  private deadline(expiresAt: Date, timezone = 'America/Mexico_City'): string {
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: timezone,
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(expiresAt);
  }

  async create(
    userId: number,
    dto: CreateReservationDto,
  ): Promise<PublicReservation> {
    const account = await this.users.findOneByOrFail({ id: userId });
    const phone = normalizePhone(account.phone);
    if (!phone) {
      throw new BadRequestException({
        message: 'Agrega tu teléfono a tu cuenta para poder apartar.',
        code: 'PHONE_REQUIRED',
      });
    }
    const created = await this.stock.transaction(async (manager) => {
      const product = await manager.findOneBy(Product, {
        id: dto.productId,
        active: true,
        published: true,
      });
      const optica = product
        ? await manager.findOneBy(Optica, {
            id: product.opticaId,
            active: true,
            published: true,
          })
        : null;
      if (!product || !optica || !(await this.catalog.isVisible(optica.id))) {
        throw new NotFoundException('Producto no encontrado');
      }
      const branch = await manager.findOneBy(Branch, {
        id: dto.branchId,
        opticaId: optica.id,
        active: true,
      });
      if (!branch) throw new NotFoundException('Sucursal no encontrada');
      if (!product.tracksStock) {
        throw new BadRequestException({
          message: 'Este producto no se puede apartar en línea.',
          code: 'NOT_RESERVABLE',
        });
      }

      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `reservation:${optica.id}:user:${userId}`,
      ]);
      const active = await manager.countBy(Reservation, {
        opticaId: optica.id,
        customerUserId: userId,
        status: In(ACTIVE_RESERVATION_STATUSES),
        expiresAt: MoreThan(new Date()),
      });
      if (active >= optica.maxActiveReservations) {
        throw new ConflictException({
          message: `Ya tienes ${active} apartados activos en esta óptica. Cancela uno o espera a que venza.`,
          code: 'RESERVATION_LIMIT',
        });
      }

      const now = new Date();
      const code = await this.freeCode(manager);
      const reservation = await manager.save(
        manager.create(Reservation, {
          opticaId: optica.id,
          branchId: branch.id,
          productId: product.id,
          quantity: 1,
          code,
          price: product.price,
          customerUserId: userId,
          customerName: account.name,
          customerPhone: phone,
          customerEmail: account.email,
          note: dto.note?.trim() || null,
          status: 'pending',
          expiresAt: new Date(
            now.getTime() + optica.reservationHours * 3_600_000,
          ),
          privacyAcceptedAt: now,
        }),
      );
      await this.stock.reserve(manager, {
        opticaId: optica.id,
        branchId: branch.id,
        productId: product.id,
        quantity: 1,
        note: code,
        refType: REFERENCE_TYPE,
        refId: reservation.id,
      });
      const patient = await this.prospects.upsertByPhone(manager, {
        opticaId: optica.id,
        branchId: branch.id,
        name: reservation.customerName,
        phone,
        email: reservation.customerEmail,
        source: 'portal',
        privacyAcceptedAt: now,
      });
      reservation.patientId = patient.id;
      await manager.save(reservation);
      await this.prospects.scheduleFollowUp(manager, {
        opticaId: optica.id,
        branchId: branch.id,
        patientId: patient.id,
        type: 'reservation',
        dueOn: localDate(now, branch.timezone),
        note: `Apartado ${code}: ${product.name}`,
        refType: REFERENCE_TYPE,
        refId: reservation.id,
      });
      announceReservation(this.realtime, manager, reservation, 'pending');
      await this.inbox.notifyStaff(
        manager,
        { opticaId: optica.id, branchId: branch.id, roles: FRONT_DESK },
        {
          type: 'reservation.new',
          mail: true,
          title: `Apartado nuevo ${code}`,
          body: `${reservation.customerName} apartó ${product.name} en ${branch.name}.`,
          refType: REFERENCE_TYPE,
          refId: reservation.id,
          data: { code, branchId: branch.id },
        },
      );
      return { reservation, product, optica, branch };
    });

    const { reservation, product, optica, branch } = created;
    if (reservation.customerEmail) {
      await this.notifications.email({
        opticaId: reservation.opticaId,
        to: reservation.customerEmail,
        name: reservation.customerName,
        subject: `Tu apartado ${reservation.code} en ${optica.name}`,
        body: `Apartaste ${product.name} en ${optica.name}, sucursal ${branch.name}. Tu folio es ${reservation.code}.\n\nLa óptica todavía debe confirmarlo; te avisaremos por correo. Pasa por él antes del ${this.deadline(reservation.expiresAt, branch.timezone)}.`,
        refType: REFERENCE_TYPE,
        refId: reservation.id,
      });
    }
    return (await this.publicViews([reservation]))[0];
  }

  private async freeCode(manager: EntityManager): Promise<string> {
    for (;;) {
      const code = newReservationCode();
      if (!(await manager.existsBy(Reservation, { code }))) return code;
    }
  }

  async ofCustomer(userId: number): Promise<PublicReservation[]> {
    const rows = await this.reservations.find({
      where: { customerUserId: userId },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 100,
    });
    return this.publicViews(rows);
  }

  /** El apartado de esa cuenta; el de otra persona responde 404 como si no existiera. */
  async findOfCustomer(userId: number, code: string): Promise<Reservation> {
    const reservation = await this.reservations.findOneBy({
      code: code.toUpperCase(),
      customerUserId: userId,
    });
    if (!reservation) throw new NotFoundException('Apartado no encontrado');
    return reservation;
  }

  async statusOf(userId: number, code: string): Promise<PublicReservation> {
    const reservation = await this.findOfCustomer(userId, code);
    return (await this.publicViews([reservation]))[0];
  }

  async cancel(userId: number, code: string): Promise<PublicReservation> {
    const reservation = await this.findOfCustomer(userId, code);
    const done = await this.stock.transaction(async (manager) => {
      const moved = await this.transition(
        manager,
        reservation.id,
        ACTIVE_RESERVATION_STATUSES,
        { status: 'cancelled', resolvedAt: new Date() },
      );
      if (!moved) return false;
      await this.releaseStock(manager, reservation, 'Apartado cancelado');
      const pickups = await cancelPickups(manager, [reservation.id]);
      await this.prospects.closeFollowUps(
        manager,
        reservation.opticaId,
        REFERENCE_TYPE,
        reservation.id,
      );
      announceReservation(this.realtime, manager, reservation, 'cancelled');
      for (const pickup of pickups) {
        announceAppointment(this.realtime, manager, pickup);
      }
      const product = await manager.findOneByOrFail(Product, {
        id: reservation.productId,
      });
      await this.inbox.notifyStaff(
        manager,
        {
          opticaId: reservation.opticaId,
          branchId: reservation.branchId,
          roles: FRONT_DESK,
        },
        {
          type: 'reservation.cancelled',
          mail: true,
          title: `Apartado cancelado ${reservation.code}`,
          body: `${reservation.customerName} canceló su apartado ${reservation.code} (${product.name}).`,
          refType: REFERENCE_TYPE,
          refId: reservation.id,
          data: { code: reservation.code, branchId: reservation.branchId },
        },
      );
      return true;
    });
    if (!done) {
      await this.expireDue();
      throw closedError();
    }
    return this.statusOf(userId, code);
  }

  private staffScope(
    user: AuthUser,
    builder: SelectQueryBuilder<Reservation>,
    branchId?: number,
  ) {
    builder.where('r.opticaId = :opticaId', { opticaId: opticaOf(user) });
    const scoped = user.branchId ?? branchId;
    if (scoped)
      builder.andWhere('r.branchId = :branchId', { branchId: scoped });
  }

  async list(
    user: AuthUser,
    query: ReservationListQueryDto,
  ): Promise<Page<StaffReservation>> {
    const { limit, skip } = pageOf(query);
    const now = new Date();
    const builder = this.reservations.createQueryBuilder('r');
    this.staffScope(user, builder, query.branchId);
    if (query.status) {
      if (isActive(query.status)) {
        builder.andWhere('r.status = :status AND r.expiresAt > :now', {
          status: query.status,
          now,
        });
      } else if (query.status === 'expired') {
        builder.andWhere(
          new Brackets((inner) =>
            inner
              .where('r.status = :status', { status: 'expired' })
              .orWhere('r.status IN (:...active) AND r.expiresAt <= :now', {
                active: ACTIVE_RESERVATION_STATUSES,
                now,
              }),
          ),
        );
      } else {
        builder.andWhere('r.status = :status', { status: query.status });
      }
    }
    if (query.q?.trim()) {
      builder.andWhere(
        '(r.code ILIKE :q OR r.customerName ILIKE :q OR r.customerPhone LIKE :q)',
        { q: likePattern(query.q) },
      );
    }
    const [rows, total] = await builder
      .orderBy('r.createdAt', 'DESC')
      .addOrderBy('r.id', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    return toPage(await this.staffViews(rows), total, query);
  }

  async summary(user: AuthUser): Promise<ReservationSummary> {
    const now = new Date();
    const builder = this.reservations.createQueryBuilder('r');
    this.staffScope(user, builder);
    const rows = await builder
      .select(
        `CASE WHEN r.status IN ('pending', 'confirmed') AND r."expiresAt" <= :now THEN 'expired' ELSE r.status END`,
        'status',
      )
      .addSelect('COUNT(*)', 'total')
      .addSelect(
        `COUNT(*) FILTER (WHERE r.status IN ('pending', 'confirmed') AND r."expiresAt" > :now AND r."expiresAt" <= :soon)`,
        'soon',
      )
      .setParameters({
        now,
        soon: new Date(now.getTime() + SOON_HOURS * 3_600_000),
      })
      .groupBy('1')
      .getRawMany<{ status: ReservationStatus; total: string; soon: string }>();
    const counts: ReservationSummary['counts'] = {
      pending: 0,
      confirmed: 0,
      rejected: 0,
      cancelled: 0,
      expired: 0,
      fulfilled: 0,
    };
    let expiringSoon = 0;
    for (const row of rows) {
      counts[row.status] = Number(row.total);
      expiringSoon += Number(row.soon);
    }
    return { counts, expiringSoon, unreadMessages: await this.unread(user) };
  }

  private unread(user: AuthUser): Promise<number> {
    const builder = this.messages
      .createQueryBuilder('m')
      .innerJoin(Reservation, 'r', 'r.id = m.reservationId')
      .where('m.opticaId = :opticaId', { opticaId: opticaOf(user) })
      .andWhere("m.sender = 'customer' AND m.readAt IS NULL");
    if (user.branchId) {
      builder.andWhere('r.branchId = :branchId', { branchId: user.branchId });
    }
    return builder.getCount();
  }

  /** El apartado de la óptica de quien pregunta (y de su sucursal, si tiene una). */
  async findOwned(user: AuthUser, id: number): Promise<Reservation> {
    const builder = this.reservations.createQueryBuilder('r');
    this.staffScope(user, builder);
    const reservation = await builder.andWhere('r.id = :id', { id }).getOne();
    if (!reservation) throw new NotFoundException('Apartado no encontrado');
    return reservation;
  }

  async detail(user: AuthUser, id: number): Promise<StaffReservationDetail> {
    const reservation = await this.findOwned(user, id);
    const [view] = await this.staffViews([reservation]);
    const optica = await this.opticas.findOneByOrFail({
      id: reservation.opticaId,
    });
    return {
      ...view,
      whatsappLink: NotificationsService.whatsappLink(
        reservation.customerPhone,
        `Hola ${reservation.customerName}, te escribimos de ${optica.name} sobre tu apartado ${reservation.code}.`,
      ),
    };
  }

  async confirm(user: AuthUser, id: number): Promise<StaffReservation> {
    const reservation = await this.findOwned(user, id);
    const [optica, branch] = await Promise.all([
      this.opticas.findOneByOrFail({ id: reservation.opticaId }),
      this.branches.findOneByOrFail({ id: reservation.branchId }),
    ]);
    const done = await this.stock.transaction(async (manager) => {
      const moved = await this.transition(manager, id, ['pending'], {
        status: 'confirmed',
        confirmedAt: new Date(),
      });
      if (!moved) return false;
      announceReservation(this.realtime, manager, reservation, 'confirmed');
      await this.notifyCustomer(manager, reservation, {
        type: 'reservation.confirmed',
        mail: true,
        title: 'Apartado confirmado',
        body: `${optica.name} confirmó tu apartado ${reservation.code}. Te esperamos en ${branch.name} antes del ${this.deadline(reservation.expiresAt, branch.timezone)}.`,
        refType: REFERENCE_TYPE,
        refId: reservation.id,
        data: { code: reservation.code, branchId: reservation.branchId },
      });
      return true;
    });
    if (!done) {
      await this.expireDue();
      throw closedError();
    }
    return (await this.staffViews([await this.findOwned(user, id)]))[0];
  }

  async reject(
    user: AuthUser,
    id: number,
    dto: RejectReservationDto,
  ): Promise<StaffReservation> {
    const reservation = await this.findOwned(user, id);
    const reason = dto.reason.trim();
    const optica = await this.opticas.findOneByOrFail({
      id: reservation.opticaId,
    });
    const done = await this.stock.transaction(async (manager) => {
      const moved = await this.transition(
        manager,
        id,
        ACTIVE_RESERVATION_STATUSES,
        {
          status: 'rejected',
          resolvedAt: new Date(),
          resolvedByUserId: user.id,
          rejectReason: reason,
        },
      );
      if (!moved) return false;
      await this.releaseStock(
        manager,
        reservation,
        'Apartado rechazado',
        user.id,
      );
      const pickups = await cancelPickups(manager, [id]);
      await this.prospects.closeFollowUps(
        manager,
        reservation.opticaId,
        REFERENCE_TYPE,
        id,
      );
      announceReservation(this.realtime, manager, reservation, 'rejected');
      for (const pickup of pickups) {
        announceAppointment(this.realtime, manager, pickup);
      }
      await this.notifyCustomer(manager, reservation, {
        type: 'reservation.rejected',
        mail: true,
        title: 'Apartado rechazado',
        body: `${optica.name} no pudo mantener tu apartado ${reservation.code}. Motivo: ${reason}.`,
        refType: REFERENCE_TYPE,
        refId: id,
        data: { code: reservation.code, branchId: reservation.branchId },
      });
      return true;
    });
    if (!done) {
      await this.expireDue();
      throw closedError();
    }
    return (await this.staffViews([await this.findOwned(user, id)]))[0];
  }

  async extend(
    user: AuthUser,
    id: number,
    dto: ExtendReservationDto,
  ): Promise<StaffReservation> {
    const reservation = await this.findOwned(user, id);
    const [optica, branch] = await Promise.all([
      this.opticas.findOneByOrFail({ id: reservation.opticaId }),
      this.branches.findOneByOrFail({ id: reservation.branchId }),
    ]);
    const done = await this.stock.transaction(async (manager) => {
      const result = await manager
        .createQueryBuilder()
        .update(Reservation)
        .set({
          expiresAt: () => `"expiresAt" + make_interval(hours => :extraHours)`,
        })
        .where('id = :id AND status IN (:...active) AND "expiresAt" > now()', {
          id,
          active: ACTIVE_RESERVATION_STATUSES,
        })
        .setParameter('extraHours', dto.hours)
        .returning(['expiresAt'])
        .execute();
      const [row] = result.raw as Pick<Reservation, 'expiresAt'>[];
      if (!row) return false;
      announceReservation(
        this.realtime,
        manager,
        reservation,
        reservation.status,
      );
      await this.notifyCustomer(manager, reservation, {
        type: 'reservation.extended',
        mail: true,
        title: 'Apartado alargado',
        body: `${optica.name} alargó tu apartado ${reservation.code}. Ahora vence el ${this.deadline(row.expiresAt, branch.timezone)}.`,
        refType: REFERENCE_TYPE,
        refId: id,
        data: { code: reservation.code, branchId: reservation.branchId },
      });
      return true;
    });
    if (!done) {
      await this.expireDue();
      throw closedError();
    }
    return (await this.staffViews([await this.findOwned(user, id)]))[0];
  }
}
