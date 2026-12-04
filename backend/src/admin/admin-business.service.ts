import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AccountCodePurpose } from '../auth/account-code.entity';
import { AccountCodesService } from '../auth/account-codes.service';
import { accessOf } from '../billing/billing.service';
import type { SubscriptionStatus } from '../billing/optica-subscription.entity';
import { BillingInterval, monthlyValue, type PlanKey } from '../billing/plans';
import { Page, pageOf, toPage } from '../common/pagination';
import { likePattern } from '../inventory/like';
import { SettingsService } from '../settings/settings.service';
import { User, UserRole } from '../users/user.entity';
import {
  ListAccountsDto,
  ListChargesDto,
  SubscriptionState,
  UpdateAccountDto,
} from './dto/admin.dto';

const DAY = 86_400_000;
/** Los cortes de mes y los totales se calculan con el día de esta zona. */
const TZ = 'America/Mexico_City';
const TRIAL_WARNING_DAYS = 3;

export interface SubscriptionSummary {
  /** Lo que tendría la óptica con el cobro prendido. */
  state: SubscriptionState;
  plan: PlanKey;
  interval: BillingInterval;
  trialEndsAt: Date | null;
  paidUntil: Date | null;
  /** Hasta cuándo puede registrar; `null` si se renueva sola. */
  accessUntil: Date | null;
  cardLast4: string | null;
  cardBrand: string | null;
  inConekta: boolean;
}

export interface OpticaBusiness {
  ownerName: string | null;
  ownerEmail: string | null;
  /** Total pagado a Nítido, pesos MXN. */
  paid: number;
  subscription: SubscriptionSummary;
}

export interface AdminOpticaRef extends OpticaBusiness {
  id: number;
  name: string;
  active: boolean;
  createdAt: Date;
}

export interface AdminCharge {
  id: number;
  opticaId: number;
  opticaName: string;
  orderId: string;
  amount: number;
  plan: PlanKey;
  interval: BillingInterval;
  description: string;
  cardLast4: string | null;
  createdAt: Date;
}

export interface AdminAccount {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  active: boolean;
  approved: boolean;
  emailVerified: boolean;
  createdAt: Date;
  optica: { id: number; name: string; active: boolean } | null;
}

export interface AdminBusiness {
  billingEnabled: boolean;
  subscriptions: Record<SubscriptionState, number>;
  /** Ingreso mensual recurrente de las suscripciones activas (el anual repartido en 12). */
  mrr: number;
  revenue: { month: number; previous: number; total: number };
  /** Últimos 12 meses, del más viejo al actual. */
  months: { month: string; revenue: number; opticas: number }[];
  newOpticas30: number;
  /** Cuentas del personal que no han confirmado su correo o esperan aprobación. */
  pendingAccounts: number;
  recentCharges: AdminCharge[];
  recentOpticas: AdminOpticaRef[];
  /** Pruebas sin tarjeta que terminan en los próximos 3 días. */
  trialsEnding: AdminOpticaRef[];
  /** Suscripciones con un cobro rechazado: siguen en su periodo de gracia o ya vencieron. */
  pastDue: AdminOpticaRef[];
  /** Correos en cola; `failing` son los que ya fallaron al menos una vez. */
  mail: { queued: number; failing: number; lastError: string | null };
}

interface OpticaRow {
  id: number;
  name: string;
  active: boolean;
  createdAt: Date;
  ownerName: string | null;
  ownerEmail: string | null;
  paid: number;
  plan: PlanKey | null;
  interval: BillingInterval | null;
  status: SubscriptionStatus | null;
  trialEndsAt: Date | null;
  paidUntil: Date | null;
  cardLast4: string | null;
  cardBrand: string | null;
  inConekta: boolean;
}

const OPTICA_SELECT = `
  SELECT o."id", o."name", o."active", o."createdAt",
    s."plan", s."interval", s."status", s."trialEndsAt", s."paidUntil",
    s."cardLast4", s."cardBrand", (s."conektaCustomerId" IS NOT NULL) AS "inConekta",
    (SELECT COALESCE(SUM(b."amount"), 0)::float FROM "billing_charges" b
      WHERE b."opticaId" = o."id") AS "paid",
    w."name" AS "ownerName", w."email" AS "ownerEmail"
  FROM "opticas" o
  LEFT JOIN "optica_subscriptions" s ON s."opticaId" = o."id"
  LEFT JOIN LATERAL (
    SELECT u."name", u."email" FROM "users" u
    WHERE u."opticaId" = o."id" AND u."role" = 'owner'
    ORDER BY u."id" LIMIT 1
  ) w ON true`;

const ACCOUNT_SELECT = `
  SELECT u."id", u."name", u."email", u."role", u."phone", u."active", u."approved",
    (u."emailVerifiedAt" IS NOT NULL) AS "emailVerified", u."createdAt",
    o."id" AS "opticaId", o."name" AS "opticaName", o."active" AS "opticaActive"
  FROM "users" u LEFT JOIN "opticas" o ON o."id" = u."opticaId"`;

function summarize(row: OpticaRow, now: Date): SubscriptionSummary {
  if (!row.status || !row.trialEndsAt) {
    return {
      state: 'trialing',
      plan: 'basico',
      interval: 'month',
      trialEndsAt: null,
      paidUntil: null,
      accessUntil: null,
      cardLast4: null,
      cardBrand: null,
      inConekta: false,
    };
  }
  const { until, expired } = accessOf(
    {
      status: row.status,
      trialEndsAt: row.trialEndsAt,
      paidUntil: row.paidUntil,
    },
    now,
  );
  return {
    state: expired ? 'expired' : row.status,
    plan: row.plan ?? 'basico',
    interval: row.interval ?? 'month',
    trialEndsAt: row.trialEndsAt,
    paidUntil: row.paidUntil,
    accessUntil: row.status === 'active' ? null : until,
    cardLast4: row.cardLast4,
    cardBrand: row.cardBrand,
    inConekta: row.inConekta,
  };
}

const toRef = (row: OpticaRow, now: Date): AdminOpticaRef => ({
  id: row.id,
  name: row.name,
  active: row.active,
  createdAt: row.createdAt,
  ownerName: row.ownerName,
  ownerEmail: row.ownerEmail,
  paid: row.paid,
  subscription: summarize(row, now),
});

interface AccountRow extends Omit<AdminAccount, 'optica'> {
  opticaId: number | null;
  opticaName: string | null;
  opticaActive: boolean | null;
}

const toAccount = ({
  opticaId,
  opticaName,
  opticaActive,
  ...account
}: AccountRow): AdminAccount => ({
  ...account,
  optica:
    opticaId === null
      ? null
      : { id: opticaId, name: opticaName ?? '', active: !!opticaActive },
});

const byUntil = (a: AdminOpticaRef, b: AdminOpticaRef) =>
  (a.subscription.accessUntil?.getTime() ?? 0) -
  (b.subscription.accessUntil?.getTime() ?? 0);

/**
 * El negocio de Nítido visto desde la consola: suscripciones, ingresos, pagos y las cuentas del
 * personal. Nunca expone datos de pacientes.
 */
@Injectable()
export class AdminBusinessService {
  constructor(
    @InjectDataSource() private readonly data: DataSource,
    private readonly settings: SettingsService,
    private readonly codes: AccountCodesService,
  ) {}

  async opticaRefs(ids?: number[]): Promise<AdminOpticaRef[]> {
    if (ids && !ids.length) return [];
    const now = new Date();
    const rows = await this.data.query<OpticaRow[]>(
      `${OPTICA_SELECT} ${ids ? 'WHERE o."id" = ANY($1)' : ''}
       ORDER BY o."createdAt" DESC, o."id" DESC`,
      ids ? [ids] : [],
    );
    return rows.map((row) => toRef(row, now));
  }

  async business(): Promise<AdminBusiness> {
    const now = new Date();
    const [
      opticas,
      [{ pendingAccounts }],
      [revenue],
      months,
      charges,
      enabled,
      [mail],
    ] = await Promise.all([
      this.opticaRefs(),
      this.data.query<{ pendingAccounts: number }[]>(
        `SELECT COUNT(*)::int AS "pendingAccounts" FROM "users"
           WHERE "opticaId" IS NOT NULL AND "active"
             AND (NOT "approved" OR "emailVerifiedAt" IS NULL)`,
      ),
      this.data.query<{ month: number; previous: number; total: number }[]>(
        `SELECT
             COALESCE(SUM("amount") FILTER (
               WHERE date_trunc('month', "createdAt" AT TIME ZONE $1)
                   = date_trunc('month', now() AT TIME ZONE $1)), 0)::float AS "month",
             COALESCE(SUM("amount") FILTER (
               WHERE date_trunc('month', "createdAt" AT TIME ZONE $1)
                   = date_trunc('month', now() AT TIME ZONE $1) - interval '1 month'), 0)::float AS "previous",
             COALESCE(SUM("amount"), 0)::float AS "total"
           FROM "billing_charges"`,
        [TZ],
      ),
      this.data.query<{ month: string; revenue: number; opticas: number }[]>(
        `SELECT to_char(m, 'YYYY-MM') AS "month",
             (SELECT COALESCE(SUM(b."amount"), 0)::float FROM "billing_charges" b
               WHERE date_trunc('month', b."createdAt" AT TIME ZONE $1) = m) AS "revenue",
             (SELECT COUNT(*)::int FROM "opticas" o
               WHERE date_trunc('month', o."createdAt" AT TIME ZONE $1) = m) AS "opticas"
           FROM generate_series(
             date_trunc('month', now() AT TIME ZONE $1) - interval '11 months',
             date_trunc('month', now() AT TIME ZONE $1),
             interval '1 month') AS m
           ORDER BY m`,
        [TZ],
      ),
      this.charges({ limit: 6 }),
      this.settings.billingEnabled(),
      this.data.query<
        { queued: number; failing: number; lastError: string | null }[]
      >(
        `SELECT COUNT(*)::int AS "queued",
           COUNT(*) FILTER (WHERE "attempts" > 0)::int AS "failing",
           (SELECT "lastError" FROM "mail_jobs" WHERE "lastError" IS NOT NULL
             ORDER BY "id" DESC LIMIT 1) AS "lastError"
         FROM "mail_jobs"`,
      ),
    ]);

    const subscriptions: Record<SubscriptionState, number> = {
      trialing: 0,
      active: 0,
      past_due: 0,
      canceled: 0,
      expired: 0,
    };
    let mrr = 0;
    for (const { subscription } of opticas) {
      subscriptions[subscription.state] += 1;
      if (subscription.state === 'active') {
        mrr += monthlyValue(subscription.plan, subscription.interval);
      }
    }
    const soon = new Date(now.getTime() + TRIAL_WARNING_DAYS * DAY);
    return {
      billingEnabled: enabled,
      mail,
      subscriptions,
      mrr: Math.round(mrr),
      revenue,
      months,
      newOpticas30: opticas.filter(
        (optica) =>
          now.getTime() - new Date(optica.createdAt).getTime() < 30 * DAY,
      ).length,
      pendingAccounts,
      recentCharges: charges.items,
      recentOpticas: opticas.slice(0, 6),
      trialsEnding: opticas
        .filter(
          ({ active, subscription: s }) =>
            active &&
            s.state === 'trialing' &&
            !s.cardLast4 &&
            !!s.accessUntil &&
            s.accessUntil < soon,
        )
        .sort(byUntil)
        .slice(0, 8),
      pastDue: opticas
        .filter(
          ({ active, subscription: s }) =>
            active &&
            s.inConekta &&
            (s.state === 'past_due' ||
              (s.state === 'expired' && !!s.cardLast4)),
        )
        .sort(byUntil)
        .slice(0, 8),
    };
  }

  async charges(
    dto: ListChargesDto,
  ): Promise<Page<AdminCharge> & { amount: number }> {
    const where = [`(o."name" ILIKE $1 OR b."orderId" ILIKE $1)`];
    const params: unknown[] = [likePattern(dto.q ?? '')];
    if (dto.opticaId) {
      params.push(dto.opticaId);
      where.push(`b."opticaId" = $${params.length}`);
    }
    if (dto.from) {
      params.push(new Date(dto.from));
      where.push(`b."createdAt" >= $${params.length}`);
    }
    if (dto.to) {
      params.push(new Date(dto.to));
      where.push(`b."createdAt" < $${params.length}`);
    }
    const from = `FROM "billing_charges" b JOIN "opticas" o ON o."id" = b."opticaId"
      WHERE ${where.join(' AND ')}`;
    const { limit, skip } = pageOf(dto);
    const [items, [totals]] = await Promise.all([
      this.data.query<AdminCharge[]>(
        `SELECT b."id", b."opticaId", o."name" AS "opticaName", b."orderId",
           b."amount"::float AS "amount", b."plan", b."interval", b."description",
           b."cardLast4", b."createdAt"
         ${from} ORDER BY b."createdAt" DESC, b."id" DESC
         LIMIT ${limit} OFFSET ${skip}`,
        params,
      ),
      this.data.query<{ total: number; amount: number }[]>(
        `SELECT COUNT(*)::int AS "total", COALESCE(SUM(b."amount"), 0)::float AS "amount" ${from}`,
        params,
      ),
    ]);
    return { ...toPage(items, totals.total, dto), amount: totals.amount };
  }

  async accounts(dto: ListAccountsDto): Promise<Page<AdminAccount>> {
    const where = [
      `u."role" <> 'customer'`,
      `(u."name" ILIKE $1 OR u."email" ILIKE $1)`,
    ];
    const params: unknown[] = [likePattern(dto.q ?? '')];
    if (dto.role) {
      params.push(dto.role);
      where.push(`u."role" = $${params.length}`);
    }
    if (dto.opticaId) {
      params.push(dto.opticaId);
      where.push(`u."opticaId" = $${params.length}`);
    }
    if (dto.status === 'inactive') where.push(`NOT u."active"`);
    if (dto.status === 'active') {
      where.push(
        `u."active" AND u."approved" AND u."emailVerifiedAt" IS NOT NULL`,
      );
    }
    if (dto.status === 'pending') {
      where.push(
        `u."active" AND (NOT u."approved" OR u."emailVerifiedAt" IS NULL)`,
      );
    }
    const filter = `WHERE ${where.join(' AND ')}`;
    const { limit, skip } = pageOf(dto);
    const [items, [{ total }]] = await Promise.all([
      this.data.query<AccountRow[]>(
        `${ACCOUNT_SELECT} ${filter} ORDER BY u."createdAt" DESC, u."id" DESC
         LIMIT ${limit} OFFSET ${skip}`,
        params,
      ),
      this.data.query<{ total: number }[]>(
        `SELECT COUNT(*)::int AS "total" FROM "users" u ${filter}`,
        params,
      ),
    ]);
    return toPage(items.map(toAccount), total, dto);
  }

  async updateAccount(
    actorId: number,
    id: number,
    dto: UpdateAccountDto,
  ): Promise<AdminAccount> {
    const users = this.data.getRepository(User);
    const user = await this.findAccount(id);
    if (id === actorId && dto.active === false) {
      throw new BadRequestException('No puedes desactivar tu propia cuenta');
    }
    if (dto.name !== undefined) user.name = dto.name.trim();
    if (dto.approved !== undefined) user.approved = dto.approved;
    if (dto.emailVerified && !user.emailVerifiedAt) {
      user.emailVerifiedAt = new Date();
    }
    if (dto.active !== undefined && dto.active !== user.active) {
      user.active = dto.active;
      if (!dto.active) user.sessionVersion += 1;
    }
    await users.save(user);
    const [row] = await this.data.query<AccountRow[]>(
      `${ACCOUNT_SELECT} WHERE u."id" = $1`,
      [id],
    );
    return toAccount(row);
  }

  /** Le manda a la persona un código para poner una contraseña nueva. */
  async sendPasswordReset(id: number): Promise<{ sent: boolean }> {
    const user = await this.findAccount(id);
    if (!user.active) {
      throw new BadRequestException(
        'Activa la cuenta antes de mandar el código',
      );
    }
    return { sent: await this.codes.issue(user, AccountCodePurpose.Reset) };
  }

  /** Cierra todas las sesiones abiertas de la cuenta. */
  async signOutAccount(id: number): Promise<void> {
    const user = await this.findAccount(id);
    await this.data
      .getRepository(User)
      .increment({ id: user.id }, 'sessionVersion', 1);
  }

  private async findAccount(id: number): Promise<User> {
    const user = await this.data.getRepository(User).findOneBy({ id });
    if (!user || user.role === UserRole.Customer) {
      throw new NotFoundException('Cuenta no encontrada');
    }
    return user;
  }
}
