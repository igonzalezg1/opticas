import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  accessOf,
  BillingService,
  CONEKTA_CLIENT,
} from '../billing/billing.service';
import { ConektaClient, ConektaHttpClient } from '../billing/conekta.client';
import { ensureConektaPlans, SyncedPlan } from '../billing/ensure-plans';
import { OpticaSubscription } from '../billing/optica-subscription.entity';
import type { PlanKey } from '../billing/plans';
import { Branch } from '../branches/branch.entity';
import { addMonths, localDate, startOfLocalDay } from '../common/dates';
import { Page, pageOf, PageQueryDto, toPage } from '../common/pagination';
import { likePattern } from '../inventory/like';
import { Product } from '../inventory/product.entity';
import { Optica } from '../opticas/optica.entity';
import { Reservation } from '../portal/reservation.entity';
import { Sale } from '../sales/sale.entity';
import { BillingSwitch, SettingsService } from '../settings/settings.service';
import { User, UserRole } from '../users/user.entity';
import {
  AdminBusiness,
  AdminBusinessService,
  AdminCharge,
  OpticaBusiness,
} from './admin-business.service';
import { GrantDto, ListOpticasDto } from './dto/admin.dto';

/** Los conteos "del mes" de toda la plataforma usan el mes calendario de esta zona. */
const MONTH_TIMEZONE = 'America/Mexico_City';

export interface AdminBilling extends BillingSwitch {
  conekta: {
    privateKey: boolean;
    publicKey: boolean;
    /** Sin llave privada y con servicios simulados: las tarjetas las aprueba un Conekta falso. */
    simulated: boolean;
  };
}

export interface AdminSummary {
  opticas: { total: number; active: number; published: number };
  staffAccounts: number;
  customers: number;
  publishedProducts: number;
  reservations: { active: number; thisMonth: number };
  sales: { thisMonthCount: number; thisMonthAmount: number };
  business: AdminBusiness;
}

export type AdminSubscriptionStatus = OpticaSubscription['status'] | 'expired';

export interface AdminOptica extends OpticaBusiness {
  id: number;
  name: string;
  slug: string;
  active: boolean;
  published: boolean;
  createdAt: Date;
  branchCount: number;
  accountCount: number;
  publishedProducts: number;
  activeReservations: number;
  plan: PlanKey;
  subscriptionStatus: AdminSubscriptionStatus;
}

export interface AdminOpticaDetail extends AdminOptica {
  branches: {
    id: number;
    name: string;
    city: string | null;
    state: string | null;
    active: boolean;
  }[];
  staff: {
    id: number;
    name: string;
    email: string;
    role: UserRole;
    active: boolean;
    approved: boolean;
    emailVerified: boolean;
  }[];
  charges: AdminCharge[];
}

export interface AdminCustomer {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  active: boolean;
  createdAt: Date;
  reservationCount: number;
}

const counts = (rows: { id: number; total: string }[]) =>
  new Map(rows.map((row) => [row.id, Number(row.total)]));

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Reservation)
    private readonly reservations: Repository<Reservation>,
    @InjectRepository(Sale) private readonly sales: Repository<Sale>,
    @InjectRepository(OpticaSubscription)
    private readonly subscriptions: Repository<OpticaSubscription>,
    private readonly settings: SettingsService,
    private readonly business: AdminBusinessService,
    private readonly subscriptionBilling: BillingService,
    private readonly config: ConfigService,
    @Inject(CONEKTA_CLIENT) private readonly conekta: ConektaClient | null,
  ) {}

  async summary(): Promise<AdminSummary> {
    const now = new Date();
    const today = localDate(now, MONTH_TIMEZONE);
    const monthStart = startOfLocalDay(
      `${today.slice(0, 7)}-01`,
      MONTH_TIMEZONE,
    );
    const monthEnd = startOfLocalDay(
      addMonths(`${today.slice(0, 7)}-01`, 1),
      MONTH_TIMEZONE,
    );
    const [
      total,
      active,
      published,
      staffAccounts,
      customers,
      publishedProducts,
      activeReservations,
      monthReservations,
      monthSales,
      business,
    ] = await Promise.all([
      this.opticas.count(),
      this.opticas.countBy({ active: true }),
      this.opticas.countBy({ published: true }),
      this.users
        .createQueryBuilder('u')
        .where('u.opticaId IS NOT NULL AND u.active = true')
        .getCount(),
      this.users.countBy({ role: UserRole.Customer }),
      this.products.countBy({ active: true, published: true }),
      this.reservations
        .createQueryBuilder('r')
        .where("r.status IN ('pending', 'confirmed') AND r.expiresAt > :now", {
          now,
        })
        .getCount(),
      this.reservations
        .createQueryBuilder('r')
        .where('r.createdAt >= :monthStart AND r.createdAt < :monthEnd', {
          monthStart,
          monthEnd,
        })
        .getCount(),
      this.sales
        .createQueryBuilder('s')
        .select('COUNT(*)', 'count')
        .addSelect('COALESCE(SUM(s.total), 0)', 'amount')
        .where("s.status IN ('open', 'paid')")
        .andWhere('s.createdAt >= :monthStart AND s.createdAt < :monthEnd', {
          monthStart,
          monthEnd,
        })
        .getRawOne<{ count: string; amount: string }>(),
      this.business.business(),
    ]);
    return {
      opticas: { total, active, published },
      staffAccounts,
      customers,
      publishedProducts,
      reservations: {
        active: activeReservations,
        thisMonth: monthReservations,
      },
      sales: {
        thisMonthCount: Number(monthSales?.count ?? 0),
        thisMonthAmount: Number(monthSales?.amount ?? 0),
      },
      business,
    };
  }

  async listOpticas(query: ListOpticasDto): Promise<Page<AdminOptica>> {
    const { limit, skip } = pageOf(query);
    const builder = this.opticas.createQueryBuilder('o');
    if (query.q?.trim()) {
      builder.where('(o.name ILIKE :q OR o.slug ILIKE :q)', {
        q: likePattern(query.q),
      });
    }
    if (query.state) {
      // El estado depende de fechas, así que se filtra ya calculado.
      const ids = (await this.business.opticaRefs())
        .filter((optica) =>
          query.state === 'inactive'
            ? !optica.active
            : optica.active && optica.subscription.state === query.state,
        )
        .map((optica) => optica.id);
      if (!ids.length) return toPage([], 0, query);
      builder.andWhere('o.id IN (:...ids)', { ids });
    }
    const [rows, total] = await builder
      .orderBy('o.createdAt', 'DESC')
      .addOrderBy('o.id', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    return toPage(await this.opticaViews(rows), total, query);
  }

  async opticaDetail(id: number): Promise<AdminOpticaDetail> {
    const optica = await this.opticas.findOneBy({ id });
    if (!optica) throw new NotFoundException('Óptica no encontrada');
    const [view] = await this.opticaViews([optica]);
    const [branches, staff, charges] = await Promise.all([
      this.branches.find({ where: { opticaId: id }, order: { id: 'ASC' } }),
      this.users.find({ where: { opticaId: id }, order: { id: 'ASC' } }),
      this.business.charges({ opticaId: id, limit: 50 }),
    ]);
    return {
      ...view,
      branches: branches.map((branch) => ({
        id: branch.id,
        name: branch.name,
        city: branch.city,
        state: branch.state,
        active: branch.active,
      })),
      staff: staff.map((member) => ({
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        active: member.active,
        approved: member.approved,
        emailVerified: !!member.emailVerifiedAt,
      })),
      charges: charges.items,
    };
  }

  /** Cortesía: mueve el fin de la prueba o el plan de una óptica que no paga. */
  async grant(id: number, dto: GrantDto): Promise<AdminOpticaDetail> {
    await this.assertOptica(id);
    if (!dto.trialEndsAt && !dto.plan) {
      throw new BadRequestException('Indica la fecha o el plan a cambiar.');
    }
    await this.subscriptionBilling.grant(id, {
      trialEndsAt: dto.trialEndsAt ? new Date(dto.trialEndsAt) : undefined,
      plan: dto.plan,
    });
    return this.opticaDetail(id);
  }

  async cancelSubscription(id: number): Promise<AdminOpticaDetail> {
    await this.assertOptica(id);
    await this.subscriptionBilling.cancel(id);
    return this.opticaDetail(id);
  }

  async refreshSubscription(id: number): Promise<AdminOpticaDetail> {
    await this.assertOptica(id);
    await this.subscriptionBilling.refresh(id);
    return this.opticaDetail(id);
  }

  private async assertOptica(id: number): Promise<void> {
    if (!(await this.opticas.existsBy({ id }))) {
      throw new NotFoundException('Óptica no encontrada');
    }
  }

  private async opticaViews(rows: Optica[]): Promise<AdminOptica[]> {
    if (!rows.length) return [];
    const ids = rows.map((row) => row.id);
    const [branchRows, accountRows, productRows, reservationRows, plans, refs] =
      await Promise.all([
        this.branches
          .createQueryBuilder('b')
          .select('b.opticaId', 'id')
          .addSelect('COUNT(*)', 'total')
          .where('b.opticaId IN (:...ids)', { ids })
          .groupBy('b.opticaId')
          .getRawMany<{ id: number; total: string }>(),
        this.users
          .createQueryBuilder('u')
          .select('u.opticaId', 'id')
          .addSelect('COUNT(*)', 'total')
          .where('u.opticaId IN (:...ids) AND u.active = true', { ids })
          .groupBy('u.opticaId')
          .getRawMany<{ id: number; total: string }>(),
        this.products
          .createQueryBuilder('p')
          .select('p.opticaId', 'id')
          .addSelect('COUNT(*)', 'total')
          .where('p.opticaId IN (:...ids)', { ids })
          .andWhere('p.active = true AND p.published = true')
          .groupBy('p.opticaId')
          .getRawMany<{ id: number; total: string }>(),
        this.reservations
          .createQueryBuilder('r')
          .select('r.opticaId', 'id')
          .addSelect('COUNT(*)', 'total')
          .where('r.opticaId IN (:...ids)', { ids })
          .andWhere(
            "r.status IN ('pending', 'confirmed') AND r.expiresAt > :now",
            {
              now: new Date(),
            },
          )
          .groupBy('r.opticaId')
          .getRawMany<{ id: number; total: string }>(),
        this.subscriptions.findBy({ opticaId: In(ids) }),
        this.business.opticaRefs(ids),
      ]);
    const businessOf = new Map(refs.map((ref) => [ref.id, ref]));
    const branchCount = counts(branchRows);
    const accountCount = counts(accountRows);
    const productCount = counts(productRows);
    const reservationCount = counts(reservationRows);
    const subscriptionOf = new Map(plans.map((row) => [row.opticaId, row]));
    return rows.map((optica) => {
      const subscription = subscriptionOf.get(optica.id);
      const {
        ownerName,
        ownerEmail,
        paid,
        subscription: summary,
      } = businessOf.get(optica.id)!;
      return {
        ownerName,
        ownerEmail,
        paid,
        subscription: summary,
        id: optica.id,
        name: optica.name,
        slug: optica.slug,
        active: optica.active,
        published: optica.published,
        createdAt: optica.createdAt,
        branchCount: branchCount.get(optica.id) ?? 0,
        accountCount: accountCount.get(optica.id) ?? 0,
        publishedProducts: productCount.get(optica.id) ?? 0,
        activeReservations: reservationCount.get(optica.id) ?? 0,
        plan: subscription?.plan ?? 'basico',
        subscriptionStatus: !subscription
          ? 'trialing'
          : accessOf(subscription).expired
            ? 'expired'
            : subscription.status,
      };
    });
  }

  async listCustomers(query: PageQueryDto): Promise<Page<AdminCustomer>> {
    const { limit, skip } = pageOf(query);
    const builder = this.users
      .createQueryBuilder('u')
      .where('u.role = :role', { role: UserRole.Customer });
    if (query.q?.trim()) {
      builder.andWhere(
        '(u.name ILIKE :q OR u.email ILIKE :q OR u.phone ILIKE :q)',
        { q: likePattern(query.q) },
      );
    }
    const [rows, total] = await builder
      .orderBy('u.createdAt', 'DESC')
      .addOrderBy('u.id', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    return toPage(await this.customerViews(rows), total, query);
  }

  private async customerViews(rows: User[]): Promise<AdminCustomer[]> {
    if (!rows.length) return [];
    const reservationRows = await this.reservations
      .createQueryBuilder('r')
      .select('r.customerUserId', 'id')
      .addSelect('COUNT(*)', 'total')
      .where('r.customerUserId IN (:...ids)', {
        ids: rows.map((row) => row.id),
      })
      .groupBy('r.customerUserId')
      .getRawMany<{ id: number; total: string }>();
    const reservationCount = counts(reservationRows);
    return rows.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      emailVerified: !!user.emailVerifiedAt,
      active: user.active,
      createdAt: user.createdAt,
      reservationCount: reservationCount.get(user.id) ?? 0,
    }));
  }

  /** Al desactivar, sus sesiones abiertas dejan de servir. */
  async setCustomerActive(id: number, active: boolean): Promise<AdminCustomer> {
    const customer = await this.users.findOneBy({
      id,
      role: UserRole.Customer,
    });
    if (!customer) throw new NotFoundException('Cliente no encontrado');
    customer.active = active;
    if (!active) customer.sessionVersion += 1;
    await this.users.save(customer);
    return (await this.customerViews([customer]))[0];
  }

  async billing(): Promise<AdminBilling> {
    return this.withConekta(await this.settings.billing());
  }

  async setBilling(
    enabled: boolean,
    adminEmail: string,
  ): Promise<AdminBilling> {
    return this.withConekta(
      await this.settings.setBilling(enabled, adminEmail),
    );
  }

  syncPlans(): Promise<SyncedPlan[]> {
    if (!(this.conekta instanceof ConektaHttpClient)) {
      throw new ServiceUnavailableException(
        'Falta la llave privada de Conekta en el servidor.',
      );
    }
    return ensureConektaPlans(this.conekta);
  }

  private withConekta(state: BillingSwitch): AdminBilling {
    const live = this.conekta instanceof ConektaHttpClient;
    return {
      ...state,
      conekta: {
        privateKey: live,
        publicKey: !!this.config.get<string>('CONEKTA_PUBLIC_KEY'),
        simulated: !!this.conekta && !live,
      },
    };
  }
}
