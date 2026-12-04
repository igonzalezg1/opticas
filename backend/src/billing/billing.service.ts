import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InboxService } from '../inbox/inbox.service';
import { Optica } from '../opticas/optica.entity';
import { CacheService } from '../cache/cache.service';
import { CATALOG_SCOPE } from '../portal/public-catalog.cache';
import { SettingsService } from '../settings/settings.service';
import { User } from '../users/user.entity';
import { BillingCharge } from './billing-charge.entity';
import {
  OpticaSubscription,
  SubscriptionStatus,
} from './optica-subscription.entity';
import {
  ConektaClient,
  ConektaError,
  ConektaSubscription,
} from './conekta.client';
import { ConektaSimulatedClient } from './conekta-simulated.client';
import { ChangePlanDto, SubscribeDto } from './dto/billing.dto';
import {
  BillingInterval,
  conektaPlanId,
  GRACE_DAYS,
  isUpgrade,
  parseConektaPlanId,
  PlanKey,
  PLANS,
  TRIAL_DAYS,
  upgradeCharge,
} from './plans';

const DAY = 86_400_000;
const PERIOD_MS: Record<BillingInterval, number> = {
  month: 30 * DAY,
  year: 365 * DAY,
};
/** Cuánto se recuerda si una óptica puede escribir, para no consultar en cada petición. */
const ACCESS_TTL = 30_000;

export const CONEKTA_CLIENT = Symbol('CONEKTA_CLIENT');

export type Access = 'full' | 'read_only';

export interface BillingStatus {
  /** `false`: el cobro está apagado y Nítido es gratis; no hay nada que contratar. */
  billingEnabled: boolean;
  plan: PlanKey;
  interval: BillingInterval;
  nextPlan: PlanKey;
  nextInterval: BillingInterval;
  /** `expired`: la prueba o lo pagado ya terminó. */
  status: SubscriptionStatus | 'expired';
  access: Access;
  trialEndsAt: Date;
  paidUntil: Date | null;
  /** Días que le quedan a la prueba o a lo pagado (si canceló o falló el cobro). */
  daysLeft: number | null;
  /** Hay suscripción en Conekta que se renueva sola. */
  autoRenew: boolean;
  seats: { used: number; max: number | null };
  card: { brand: string; last4: string } | null;
  charges: {
    id: number;
    amount: number;
    plan: PlanKey;
    interval: BillingInterval;
    description: string;
    cardLast4: string | null;
    createdAt: Date;
  }[];
}

const toDate = (seconds?: number | null) =>
  seconds ? new Date(seconds * 1000) : null;

/** Estado de Conekta → el nuestro. `paused` se trata como cobro fallido. */
function mapStatus(status: string): SubscriptionStatus {
  if (status === 'in_trial') return 'trialing';
  if (status === 'active') return 'active';
  if (status === 'canceled') return 'canceled';
  return 'past_due';
}

/** Si la óptica puede seguir registrando, según su estado y fechas. */
export function accessOf(
  row: Pick<OpticaSubscription, 'status' | 'trialEndsAt' | 'paidUntil'>,
  now = new Date(),
): { access: Access; until: Date | null; expired: boolean } {
  const paid = row.paidUntil ? new Date(row.paidUntil) : null;
  const trial = new Date(row.trialEndsAt);
  let until: Date | null;
  switch (row.status) {
    case 'active':
      return { access: 'full', until: paid, expired: false };
    case 'trialing':
      // En prueba con tarjeta (Conekta in_trial) cuenta lo que diga Conekta.
      until = paid && paid > trial ? paid : trial;
      break;
    case 'past_due':
      until = paid ? new Date(paid.getTime() + GRACE_DAYS * DAY) : null;
      break;
    case 'canceled':
      until = paid && paid > trial ? paid : trial;
      break;
  }
  const ok = !!until && until > now;
  return { access: ok ? 'full' : 'read_only', until, expired: !ok };
}

/**
 * Suscripción de cada óptica: prueba de 7 días, alta con tarjeta en Conekta, cambio de plan
 * (al subir se cobra la diferencia de los días que faltan), cancelación, cambio de tarjeta y
 * sincronización con los avisos de Conekta. También cuida el límite de cuentas del plan.
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private readonly accessCache = new Map<
    number,
    { access: Access; at: number }
  >();

  constructor(
    @InjectDataSource() private readonly data: DataSource,
    @Inject(CONEKTA_CLIENT) private readonly conekta: ConektaClient | null,
    private readonly config: ConfigService,
    private readonly settings: SettingsService,
    private readonly cache: CacheService,
    private readonly inbox: InboxService,
  ) {}

  async catalog() {
    return {
      billingEnabled: await this.settings.billingEnabled(),
      trialDays: TRIAL_DAYS,
      publicKey: this.config.get<string>('CONEKTA_PUBLIC_KEY') ?? null,
      /** `true`: no hay pasarela; la web y la app mandan un token de prueba en vez de tokenizar. */
      simulated: this.simulated,
      plans: Object.values(PLANS),
    };
  }

  /** La fila de la óptica; si no existe, arranca su prueba hoy. */
  private async ensure(opticaId: number): Promise<OpticaSubscription> {
    const repo = this.data.getRepository(OpticaSubscription);
    const found = await repo.findOneBy({ opticaId });
    if (found) return found;
    await repo
      .createQueryBuilder()
      .insert()
      .values({
        opticaId,
        trialEndsAt: new Date(Date.now() + TRIAL_DAYS * DAY),
      })
      .orIgnore()
      .execute();
    return repo.findOneByOrFail({ opticaId });
  }

  private async withSecrets(opticaId: number) {
    await this.ensure(opticaId);
    return this.data
      .getRepository(OpticaSubscription)
      .createQueryBuilder('s')
      .addSelect(['s.conektaCustomerId', 's.cardId'])
      .where('s.opticaId = :opticaId', { opticaId })
      .getOneOrFail();
  }

  private client(): ConektaClient {
    if (!this.conekta) {
      throw new ServiceUnavailableException(
        'Los pagos aún no están configurados en este servidor.',
      );
    }
    return this.conekta;
  }

  /** Cuentas que ocupan lugar: activas y aprobadas. */
  private seatsUsed(opticaId: number): Promise<number> {
    return this.data
      .getRepository(User)
      .countBy({ opticaId, active: true, approved: true });
  }

  /** Lanza 409 si la óptica ya llegó al tope de cuentas de su plan. */
  async assertSeat(opticaId: number): Promise<void> {
    if (!(await this.settings.billingEnabled())) return;
    const row = await this.ensure(opticaId);
    const max = PLANS[row.plan].maxSeats;
    if (max === null) return;
    if ((await this.seatsUsed(opticaId)) >= max) {
      throw new ConflictException({
        message: `Tu plan ${PLANS[row.plan].name} incluye hasta ${max} cuentas. Sube de plan para agregar más.`,
        code: 'SEAT_LIMIT',
      });
    }
  }

  private async assertFits(opticaId: number, plan: PlanKey) {
    const max = PLANS[plan].maxSeats;
    const used = await this.seatsUsed(opticaId);
    if (max !== null && used > max) {
      throw new ConflictException({
        message: `Tienes ${used} cuentas activas y el plan ${PLANS[plan].name} permite ${max}. Desactiva algunas o elige un plan mayor.`,
        code: 'SEAT_LIMIT',
      });
    }
  }

  /** Lo que el interceptor consulta en cada escritura; se recuerda unos segundos. */
  async access(opticaId: number): Promise<Access> {
    if (!(await this.settings.billingEnabled())) return 'full';
    const cached = this.accessCache.get(opticaId);
    if (cached && Date.now() - cached.at < ACCESS_TTL) return cached.access;
    const { access } = accessOf(await this.ensure(opticaId));
    this.accessCache.set(opticaId, { access, at: Date.now() });
    return access;
  }

  private get simulated(): boolean {
    return this.conekta instanceof ConektaSimulatedClient;
  }

  /** Sin pasarela no llegan webhooks: la renovación simulada se aplica al consultar. */
  private async renewSimulated(opticaId: number): Promise<void> {
    if (!this.simulated) return;
    const row = await this.withSecrets(opticaId);
    const due =
      row.paidUntil && new Date(row.paidUntil).getTime() <= Date.now();
    if (!row.conektaCustomerId || !due || row.status === 'canceled') return;
    await this.sync(row, this.client(), true).catch((err) =>
      this.logger.warn(`Renovación simulada fallida: ${String(err)}`),
    );
  }

  async status(opticaId: number): Promise<BillingStatus> {
    await this.renewSimulated(opticaId);
    const row = await this.ensure(opticaId);
    const [enabled, used, charges] = await Promise.all([
      this.settings.billingEnabled(),
      this.seatsUsed(opticaId),
      this.data.getRepository(BillingCharge).find({
        where: { opticaId },
        order: { createdAt: 'DESC' },
        take: 24,
      }),
    ]);
    const { access, until, expired } = accessOf(row);
    const autoRenew =
      row.status === 'active' || (row.status === 'trialing' && !!row.cardLast4);
    const showDays = row.status !== 'active' || !autoRenew;
    if (!enabled) {
      return {
        ...this.describe(row, used, charges),
        billingEnabled: false,
        status: expired ? 'trialing' : row.status,
        access: 'full',
        daysLeft: null,
        autoRenew,
        seats: { used, max: null },
      };
    }
    return {
      ...this.describe(row, used, charges),
      billingEnabled: true,
      status: expired ? 'expired' : row.status,
      access,
      daysLeft:
        showDays && until
          ? Math.max(0, Math.ceil((until.getTime() - Date.now()) / DAY))
          : null,
      autoRenew,
      seats: { used, max: PLANS[row.plan].maxSeats },
    };
  }

  private describe(
    row: OpticaSubscription,
    used: number,
    charges: BillingCharge[],
  ) {
    return {
      plan: row.plan,
      interval: row.interval,
      nextPlan: row.nextPlan,
      nextInterval: row.nextInterval,
      trialEndsAt: row.trialEndsAt,
      paidUntil: row.paidUntil,
      card:
        row.cardBrand && row.cardLast4
          ? { brand: row.cardBrand, last4: row.cardLast4 }
          : null,
      charges: charges.map((charge) => ({
        id: charge.id,
        amount: Number(charge.amount),
        plan: charge.plan,
        interval: charge.interval,
        description: charge.description,
        cardLast4: charge.cardLast4,
        createdAt: charge.createdAt,
      })),
    };
  }

  /** Alta con tarjeta. Si aún le quedan días de prueba (o pagados), el primer cobro es ese día. */
  async subscribe(
    opticaId: number,
    actor: { email: string },
    dto: SubscribeDto,
  ) {
    if (!(await this.settings.billingEnabled())) {
      throw new ConflictException({
        message: 'Por ahora Nítido es gratis: no necesitas contratar un plan.',
        code: 'BILLING_DISABLED',
      });
    }
    const conekta = this.client();
    const row = await this.withSecrets(opticaId);
    if (row.status === 'active' || row.status === 'past_due') {
      throw new ConflictException(
        'Ya tienes una suscripción. Cambia de plan desde aquí.',
      );
    }
    await this.assertFits(opticaId, dto.plan);
    const optica = await this.data
      .getRepository(Optica)
      .findOneByOrFail({ id: opticaId });

    try {
      row.conektaCustomerId ??= await conekta.createCustomer({
        name: optica.name,
        email: actor.email,
      });
      // Se guarda ya: si algo falla después, no se crea otro cliente al reintentar.
      await this.data
        .getRepository(OpticaSubscription)
        .update({ opticaId }, { conektaCustomerId: row.conektaCustomerId });
      const card = await conekta.addCard(row.conektaCustomerId, dto.tokenId);
      const { until } = accessOf(row);
      const firstCharge =
        until && until.getTime() > Date.now() + 60_000
          ? Math.floor(until.getTime() / 1000)
          : undefined;
      const subscription = await conekta.subscribe(
        row.conektaCustomerId,
        conektaPlanId(dto.plan, dto.interval),
        card.id,
        firstCharge,
      );
      if (
        subscription.status === 'past_due' ||
        subscription.status === 'paused'
      ) {
        // El primer cobro no pasó: no se deja una suscripción colgada.
        await conekta.cancel(row.conektaCustomerId).catch(() => undefined);
        throw new HttpException(
          {
            message: 'Tu banco rechazó el cobro. Intenta con otra tarjeta.',
            code: 'PAYMENT_REJECTED',
          },
          HttpStatus.PAYMENT_REQUIRED,
        );
      }
      Object.assign(row, {
        plan: dto.plan,
        interval: dto.interval,
        nextPlan: dto.plan,
        nextInterval: dto.interval,
        cardId: card.id,
        cardBrand: card.brand,
        cardLast4: card.last4,
      });
      await this.apply(row, subscription);
      if (
        subscription.status === 'active' &&
        subscription.last_billing_cycle_order_id
      ) {
        await this.recordOrder(row, subscription.last_billing_cycle_order_id);
      }
    } catch (err) {
      throw this.paymentError(err);
    }
    await this.notifySubscribed(optica, actor.email, dto);
    return this.status(opticaId);
  }

  /** Un aviso que no sale no debe tumbar una contratación ya cobrada. */
  private async notifySubscribed(
    optica: Optica,
    email: string,
    dto: SubscribeDto,
  ): Promise<void> {
    try {
      await this.data.transaction((manager) =>
        this.inbox.notifyAdmins(manager, {
          type: 'optica.subscribed',
          mail: true,
          title: 'Óptica suscrita',
          body: `${optica.name} contrató el plan ${PLANS[dto.plan].name} ${dto.interval === 'year' ? 'anual' : 'mensual'} (${email}).`,
          refType: 'optica',
          refId: optica.id,
        }),
      );
    } catch (err) {
      this.logger.warn(`No se pudo avisar de la suscripción: ${String(err)}`);
    }
  }

  /**
   * Cambio de plan o de periodo. Subir aplica hoy y cobra la diferencia de los días que faltan;
   * bajar o cambiar de periodo aplica en la siguiente renovación.
   */
  async change(opticaId: number, dto: ChangePlanDto) {
    const conekta = this.client();
    const row = await this.withSecrets(opticaId);
    if (!row.conektaCustomerId || !row.cardId || row.status === 'canceled') {
      throw new ConflictException('Primero suscríbete con una tarjeta.');
    }
    if (
      dto.plan === row.nextPlan &&
      dto.interval === row.nextInterval &&
      dto.plan === row.plan
    ) {
      return this.status(opticaId);
    }
    await this.assertFits(opticaId, dto.plan);
    try {
      const subscription = await conekta.updateSubscription(
        row.conektaCustomerId,
        {
          plan_id: conektaPlanId(dto.plan, dto.interval),
        },
      );
      const now = Date.now();
      const sameInterval = dto.interval === row.interval;
      if (isUpgrade(row.plan, dto.plan) && sameInterval) {
        const remaining = row.paidUntil
          ? new Date(row.paidUntil).getTime() - now
          : 0;
        const amount =
          row.status === 'active'
            ? upgradeCharge(
                row.plan,
                dto.plan,
                row.interval,
                remaining,
                PERIOD_MS[row.interval],
              )
            : 0;
        if (amount > 0) {
          const order = await conekta.createOrder({
            customerId: row.conektaCustomerId,
            paymentSourceId: row.cardId,
            amount: amount * 100,
            description: `Nítido: cambio a plan ${PLANS[dto.plan].name}`,
          });
          await this.saveCharge(
            row,
            order.id,
            amount,
            dto.plan,
            row.interval,
            `Cambio a ${PLANS[dto.plan].name}`,
          );
        }
        row.plan = dto.plan;
      }
      row.nextPlan = dto.plan;
      row.nextInterval = dto.interval;
      await this.apply(row, subscription, { keepPlan: true });
    } catch (err) {
      throw this.paymentError(err);
    }
    return this.status(opticaId);
  }

  /** Cancela la renovación; conserva el acceso hasta el fin de lo pagado (o de la prueba). */
  async cancel(opticaId: number) {
    const row = await this.withSecrets(opticaId);
    if (row.conektaCustomerId && (row.status !== 'canceled' || row.cardId)) {
      try {
        const subscription = await this.client().cancel(row.conektaCustomerId);
        await this.apply(row, subscription, {
          keepPlan: true,
          keepDates: true,
        });
      } catch (err) {
        if (!(err instanceof ConektaError && err.status === 404))
          throw this.paymentError(err);
      }
    }
    await this.data
      .getRepository(OpticaSubscription)
      .update({ opticaId }, { status: 'canceled' });
    this.accessCache.delete(opticaId);
    return this.status(opticaId);
  }

  /** Cambia la tarjeta con que se cobra la suscripción. */
  async updateCard(opticaId: number, tokenId: string) {
    const conekta = this.client();
    const row = await this.withSecrets(opticaId);
    if (!row.conektaCustomerId)
      throw new ConflictException('Primero suscríbete con una tarjeta.');
    try {
      const card = await conekta.addCard(row.conektaCustomerId, tokenId);
      if (row.status !== 'canceled') {
        await conekta.updateSubscription(row.conektaCustomerId, {
          card_id: card.id,
        });
      }
      await this.data
        .getRepository(OpticaSubscription)
        .update(
          { opticaId },
          { cardId: card.id, cardBrand: card.brand, cardLast4: card.last4 },
        );
    } catch (err) {
      throw this.paymentError(err);
    }
    return this.status(opticaId);
  }

  /**
   * Aviso de Conekta (`subscription.*`). No se confía en el contenido: se vuelve a consultar la
   * suscripción con la llave privada.
   */
  async handleEvent(event: {
    type?: string;
    data?: { object?: { customer_id?: string } };
  }) {
    const customerId = event.data?.object?.customer_id;
    if (
      !this.conekta ||
      !customerId ||
      !event.type?.startsWith('subscription.')
    )
      return;
    const row = await this.data
      .getRepository(OpticaSubscription)
      .createQueryBuilder('s')
      .addSelect(['s.conektaCustomerId', 's.cardId'])
      .where('s.conektaCustomerId = :customerId', { customerId })
      .getOne();
    if (!row) return;
    await this.sync(row, this.conekta, event.type === 'subscription.paid');
  }

  /** Vuelve a leer la suscripción en Conekta, por si se perdió un aviso. */
  async refresh(opticaId: number): Promise<void> {
    const row = await this.withSecrets(opticaId);
    if (!row.conektaCustomerId) {
      throw new ConflictException(
        'Esta óptica no tiene suscripción en Conekta.',
      );
    }
    try {
      await this.sync(row, this.client(), true);
    } catch (err) {
      throw this.paymentError(err);
    }
  }

  private async sync(
    row: OpticaSubscription,
    conekta: ConektaClient,
    recordPayment: boolean,
  ) {
    const subscription = await conekta.subscription(row.conektaCustomerId!);
    const renewed =
      subscription.billing_cycle_end &&
      (!row.paidUntil ||
        toDate(subscription.billing_cycle_end)! > new Date(row.paidUntil));
    if (renewed) {
      // En la renovación entra lo que estaba programado (p. ej. tras bajar de plan).
      row.plan = row.nextPlan;
      row.interval = row.nextInterval;
    }
    await this.apply(row, subscription, { keepPlan: true });
    if (recordPayment && subscription.last_billing_cycle_order_id) {
      await this.recordOrder(row, subscription.last_billing_cycle_order_id);
    }
  }

  /**
   * Al prender el cobro: toda óptica que no paga recibe `trialDays` de prueba desde hoy, para
   * que ninguna pase a solo lectura sin aviso. Las que ya pagan no cambian.
   */
  async startCharging(trialDays: number): Promise<void> {
    const until = new Date(Date.now() + trialDays * DAY);
    await this.data.query(
      `INSERT INTO "optica_subscriptions" ("opticaId", "trialEndsAt")
       SELECT c."id", $1 FROM "opticas" c
       WHERE NOT EXISTS (
         SELECT 1 FROM "optica_subscriptions" s WHERE s."opticaId" = c."id"
       )`,
      [until],
    );
    await this.data.query(
      `UPDATE "optica_subscriptions" SET "trialEndsAt" = $1
       WHERE "status" IN ('trialing', 'canceled') AND "trialEndsAt" < $1`,
      [until],
    );
    this.accessCache.clear();
    await this.cache.invalidate(CATALOG_SCOPE);
  }

  /** Cortesía desde la consola: mover el fin de la prueba o el plan de quien no paga. */
  async grant(
    opticaId: number,
    changes: { trialEndsAt?: Date; plan?: PlanKey },
  ): Promise<void> {
    const row = await this.ensure(opticaId);
    if (row.status === 'active' || row.status === 'past_due') {
      throw new ConflictException(
        'Esta óptica tiene una suscripción en Conekta; cancélala antes de darle una cortesía.',
      );
    }
    if (changes.trialEndsAt) row.trialEndsAt = changes.trialEndsAt;
    if (changes.plan) {
      row.plan = changes.plan;
      row.nextPlan = changes.plan;
    }
    await this.data.getRepository(OpticaSubscription).save(row);
    this.accessCache.delete(opticaId);
  }

  /** Copia a la fila lo que dice Conekta de la suscripción. */
  private async apply(
    row: OpticaSubscription,
    subscription: ConektaSubscription,
    options: { keepPlan?: boolean; keepDates?: boolean } = {},
  ) {
    const parsed = parseConektaPlanId(subscription.plan_id);
    if (parsed && !options.keepPlan) {
      row.plan = parsed.plan;
      row.interval = parsed.interval;
    }
    if (parsed) {
      row.nextPlan = parsed.plan;
      row.nextInterval = parsed.interval;
    }
    row.status = mapStatus(subscription.status);
    if (!options.keepDates) {
      const end =
        toDate(subscription.billing_cycle_end) ??
        toDate(subscription.trial_end);
      if (end) row.paidUntil = end;
    }
    await this.data.getRepository(OpticaSubscription).save(row);
    this.accessCache.delete(row.opticaId);
  }

  private async recordOrder(row: OpticaSubscription, orderId: string) {
    try {
      const order = await this.client().order(orderId);
      if (order.payment_status !== 'paid') return;
      await this.saveCharge(
        row,
        order.id,
        order.amount / 100,
        row.plan,
        row.interval,
        `Plan ${PLANS[row.plan].name} ${row.interval === 'year' ? 'anual' : 'mensual'}`,
        order.charges?.data[0]?.payment_method?.last4 ?? null,
      );
    } catch (err) {
      this.logger.warn(
        `No se pudo registrar la orden ${orderId}: ${String(err)}`,
      );
    }
  }

  private async saveCharge(
    row: OpticaSubscription,
    orderId: string,
    amount: number,
    plan: PlanKey,
    interval: BillingInterval,
    description: string,
    cardLast4: string | null = row.cardLast4,
  ) {
    await this.data
      .getRepository(BillingCharge)
      .createQueryBuilder()
      .insert()
      .values({
        opticaId: row.opticaId,
        orderId,
        amount: amount.toFixed(2),
        plan,
        interval,
        description,
        cardLast4,
      })
      .orIgnore()
      .execute();
  }

  /** Los rechazos de tarjeta llegan con el mensaje de Conekta (ya en español). */
  private paymentError(err: unknown): unknown {
    if (err instanceof ConektaError) {
      return new HttpException(
        { message: err.message, code: 'PAYMENT_REJECTED' },
        err.status === 402 || err.status === 422
          ? HttpStatus.PAYMENT_REQUIRED
          : HttpStatus.BAD_GATEWAY,
      );
    }
    if (err instanceof HttpException) return err;
    this.logger.error(`Error de cobro: ${String(err)}`);
    return new BadRequestException(
      'No pudimos completar el pago. Intenta de nuevo.',
    );
  }
}
