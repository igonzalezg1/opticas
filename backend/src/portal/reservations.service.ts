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
import { Branch } from '../branches/branch.entity';
import type { AuthUser } from '../common/auth';
import { localDate } from '../common/dates';
import { normalizePhone } from '../common/mexico';
import { opticaOf } from '../common/optica-staff';
import { Page, pageOf, toPage } from '../common/pagination';
import { ProspectsService } from '../crm/prospects.service';
import { likePattern } from '../inventory/like';
import { Product } from '../inventory/product.entity';
import { StockService } from '../inventory/stock.service';
import { imageUrl } from '../media/media.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Optica } from '../opticas/optica.entity';
import { CreateReservationDto } from './dto/public.dto';
import {
  ExtendReservationDto,
  RejectReservationDto,
  ReservationListQueryDto,
} from './dto/staff.dto';
import { PhoneVerificationService } from './phone-verification.service';
import {
  ACTIVE_RESERVATION_STATUSES,
  Reservation,
  ReservationStatus,
} from './reservation.entity';
import { publicBranch, PublicBranch } from './public-catalog.service';

const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const EXPIRE_BATCH = 200;
const EXPIRE_EVERY_MS = 5 * 60_000;
const SOON_HOURS = 12;
const REFERENCE_TYPE = 'reservation';

export const newReservationCode = (): string =>
  `AP-${Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')}`;

export interface PublicReservation {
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
  branch: PublicBranch;
}

export interface StaffReservation {
  id: number;
  code: string;
  status: ReservationStatus;
  quantity: number;
  price: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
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
    private readonly stock: StockService,
    private readonly prospects: ProspectsService,
    private readonly notifications: NotificationsService,
    private readonly phones: PhoneVerificationService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => {
      this.expireDue().catch((error) =>
        this.logger.error(`No se pudieron vencer los apartados: ${error}`),
      );
    }, EXPIRE_EVERY_MS);
    this.timer.unref();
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
          .returning(['id', 'opticaId', 'branchId', 'productId', 'quantity'])
          .execute();
        const rows = result.raw as Pick<
          Reservation,
          'id' | 'opticaId' | 'branchId' | 'productId' | 'quantity'
        >[];
        for (const row of rows) {
          await this.releaseStock(manager, row, 'Apartado vencido');
        }
        return rows.length;
      });
      total += batch;
      if (batch < EXPIRE_BATCH) return total;
    }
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

  private async publicViews(rows: Reservation[]): Promise<PublicReservation[]> {
    const lookup = await this.context(rows);
    const now = new Date();
    return rows.map((row) => {
      const product = lookup.product(row);
      const optica = lookup.optica(row);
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
        branch: publicBranch(lookup.branch(row)),
      };
    });
  }

  private async staffViews(rows: Reservation[]): Promise<StaffReservation[]> {
    const lookup = await this.context(rows);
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
      };
    });
  }

  private deadline(reservation: Reservation, timezone: string): string {
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: timezone,
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(reservation.expiresAt);
  }

  private notify(reservation: Reservation, body: string) {
    return this.notifications.send({
      opticaId: reservation.opticaId,
      channel: 'whatsapp',
      to: reservation.customerPhone,
      body,
      refType: REFERENCE_TYPE,
      refId: reservation.id,
    });
  }

  async create(dto: CreateReservationDto): Promise<PublicReservation> {
    const phone = await this.phones.phoneOf(dto.phoneToken);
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
      if (!product || !optica) {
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
        `reservation:${optica.id}:${phone}`,
      ]);
      const active = await manager.countBy(Reservation, {
        opticaId: optica.id,
        customerPhone: phone,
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
          customerName: dto.name.trim(),
          customerPhone: phone,
          customerEmail: dto.email?.trim().toLowerCase() || null,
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
      return { reservation, product, optica, branch };
    });

    const { reservation, product, optica, branch } = created;
    await this.notify(
      reservation,
      `${optica.name}: apartaste ${product.name} en ${branch.name}. Tu folio es ${reservation.code}. Pasa por él antes del ${this.deadline(reservation, branch.timezone)}`,
    );
    return (await this.publicViews([reservation]))[0];
  }

  private async freeCode(manager: EntityManager): Promise<string> {
    for (;;) {
      const code = newReservationCode();
      if (!(await manager.existsBy(Reservation, { code }))) return code;
    }
  }

  async ofPhone(phoneToken: string): Promise<PublicReservation[]> {
    const phone = await this.phones.phoneOf(phoneToken);
    const rows = await this.reservations.find({
      where: { customerPhone: phone },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 100,
    });
    return this.publicViews(rows);
  }

  private async findForPhone(
    code: string,
    rawPhone: string,
  ): Promise<Reservation> {
    const phone = normalizePhone(rawPhone);
    const reservation = phone
      ? await this.reservations.findOneBy({
          code: code.toUpperCase(),
          customerPhone: phone,
        })
      : null;
    if (!reservation) throw new NotFoundException('Apartado no encontrado');
    return reservation;
  }

  async status(code: string, phone: string): Promise<PublicReservation> {
    const reservation = await this.findForPhone(code, phone);
    return (await this.publicViews([reservation]))[0];
  }

  async cancel(code: string, phone: string): Promise<PublicReservation> {
    const reservation = await this.findForPhone(code, phone);
    const done = await this.stock.transaction(async (manager) => {
      const moved = await this.transition(
        manager,
        reservation.id,
        ACTIVE_RESERVATION_STATUSES,
        { status: 'cancelled', resolvedAt: new Date() },
      );
      if (!moved) return false;
      await this.releaseStock(manager, reservation, 'Apartado cancelado');
      await this.prospects.closeFollowUps(
        manager,
        reservation.opticaId,
        REFERENCE_TYPE,
        reservation.id,
      );
      return true;
    });
    if (!done) {
      await this.expireDue();
      throw closedError();
    }
    return this.status(code, phone);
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
    return { counts, expiringSoon };
  }

  private async findOwned(user: AuthUser, id: number): Promise<Reservation> {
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
    const done = await this.stock.transaction((manager) =>
      this.transition(manager, id, ['pending'], {
        status: 'confirmed',
        confirmedAt: new Date(),
      }),
    );
    if (!done) {
      await this.expireDue();
      throw closedError();
    }
    const [optica, branch] = await Promise.all([
      this.opticas.findOneByOrFail({ id: reservation.opticaId }),
      this.branches.findOneByOrFail({ id: reservation.branchId }),
    ]);
    await this.notify(
      reservation,
      `${optica.name}: tu apartado ${reservation.code} fue confirmado. Te esperamos en ${branch.name} antes del ${this.deadline(reservation, branch.timezone)}`,
    );
    return (await this.staffViews([await this.findOwned(user, id)]))[0];
  }

  async reject(
    user: AuthUser,
    id: number,
    dto: RejectReservationDto,
  ): Promise<StaffReservation> {
    const reservation = await this.findOwned(user, id);
    const reason = dto.reason.trim();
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
      await this.prospects.closeFollowUps(
        manager,
        reservation.opticaId,
        REFERENCE_TYPE,
        id,
      );
      return true;
    });
    if (!done) {
      await this.expireDue();
      throw closedError();
    }
    const optica = await this.opticas.findOneByOrFail({
      id: reservation.opticaId,
    });
    await this.notify(
      reservation,
      `${optica.name}: no pudimos mantener tu apartado ${reservation.code}. Motivo: ${reason}.`,
    );
    return (await this.staffViews([await this.findOwned(user, id)]))[0];
  }

  async extend(
    user: AuthUser,
    id: number,
    dto: ExtendReservationDto,
  ): Promise<StaffReservation> {
    await this.findOwned(user, id);
    const result = await this.reservations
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
      .execute();
    if (result.affected !== 1) {
      await this.expireDue();
      throw closedError();
    }
    return (await this.staffViews([await this.findOwned(user, id)]))[0];
  }
}
