import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Repository } from 'typeorm';
import { Branch } from '../branches/branch.entity';
import { BranchesService } from '../branches/branches.service';
import type { AuthUser } from '../common/auth';
import { money } from '../common/columns';
import { opticaOf } from '../common/optica-staff';
import { Page, pageOf, toPage } from '../common/pagination';
import { StockService } from '../inventory/stock.service';
import { whereLocalRange } from '../sales/branch-range';
import { PAYMENT_METHODS, Payment, Sale } from '../sales/sale.entity';
import type { PaymentMethod } from '../sales/sale.entity';
import { User } from '../users/user.entity';
import {
  CashMovementDto,
  CloseCashDto,
  ListSessionsQueryDto,
  OpenCashDto,
} from './dto/cash.dto';
import { CashMovement, CashSession } from './cash-session.entity';

const UNIQUE_VIOLATION = '23505';

const conflict = (message: string, code: string) =>
  new ConflictException({ message, code });

@Injectable()
export class CashService {
  constructor(
    @InjectRepository(CashSession)
    private readonly sessions: Repository<CashSession>,
    @InjectRepository(CashMovement)
    private readonly movements: Repository<CashMovement>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly branchService: BranchesService,
    private readonly stock: StockService,
  ) {}

  async current(user: AuthUser, requestedBranchId?: number) {
    const branch = await this.branchService.resolve(user, requestedBranchId);
    const session = await this.sessions.findOneBy({
      opticaId: opticaOf(user),
      branchId: branch.id,
      closedAt: IsNull(),
    });
    return session ? this.describe(session, branch) : null;
  }

  async open(user: AuthUser, dto: OpenCashDto) {
    const branch = await this.branchService.resolve(user, dto.branchId);
    const opticaId = opticaOf(user);
    const already = () =>
      conflict(
        'Ya hay una caja abierta en esta sucursal.',
        'CASH_ALREADY_OPEN',
      );
    if (
      await this.sessions.existsBy({
        branchId: branch.id,
        opticaId,
        closedAt: IsNull(),
      })
    ) {
      throw already();
    }
    try {
      const session = await this.sessions.save(
        this.sessions.create({
          opticaId,
          branchId: branch.id,
          openedByUserId: user.id,
          openingAmount: money(dto.openingAmount),
        }),
      );
      return await this.describe(session, branch);
    } catch (error) {
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
        throw already();
      }
      throw error;
    }
  }

  async addMovement(user: AuthUser, dto: CashMovementDto) {
    const branch = await this.branchService.resolve(user, dto.branchId);
    await this.stock.transaction(async (manager) => {
      const session = await this.lockedOpen(manager, user, branch.id);
      if (dto.type === 'out') {
        const { expectedCash } = await this.totals(manager, session);
        if (money(dto.amount) > expectedCash) {
          throw conflict(
            `La caja solo tiene $${expectedCash.toFixed(2)} en efectivo.`,
            'INSUFFICIENT_CASH',
          );
        }
      }
      await manager.save(
        manager.create(CashMovement, {
          cashSessionId: session.id,
          type: dto.type,
          amount: money(dto.amount),
          reason: dto.reason.trim(),
          userId: user.id,
        }),
      );
    });
    return this.current(user, branch.id);
  }

  async close(user: AuthUser, dto: CloseCashDto) {
    const branch = await this.branchService.resolve(user, dto.branchId);
    const id = await this.stock.transaction(async (manager) => {
      const session = await this.lockedOpen(manager, user, branch.id);
      const { expectedCash } = await this.totals(manager, session);
      session.expectedAmount = expectedCash;
      session.countedAmount = money(dto.countedAmount);
      session.difference = money(dto.countedAmount - expectedCash);
      session.closedAt = new Date();
      session.closedByUserId = user.id;
      session.notes = dto.notes?.trim() || null;
      await manager.save(session);
      return session.id;
    });
    return this.get(user, id);
  }

  async list(user: AuthUser, query: ListSessionsQueryDto) {
    const opticaId = opticaOf(user);
    const { skip, limit } = pageOf(query);
    const qb = this.sessions
      .createQueryBuilder('session')
      .innerJoin(Branch, 'branch', 'branch.id = session.branchId')
      .where('session.opticaId = :opticaId', { opticaId });
    const branchId = user.branchId ?? query.branchId;
    if (branchId) qb.andWhere('session.branchId = :branchId', { branchId });
    whereLocalRange(qb, 'session.openedAt', 'branch', query.from, query.to);
    const [rows, total] = await qb
      .orderBy('session.openedAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    const names = await this.names(
      rows.flatMap((row) => [row.openedByUserId, row.closedByUserId]),
    );
    const page: Page<unknown> = toPage(
      rows.map((row) => ({
        id: row.id,
        branchId: row.branchId,
        openedAt: row.openedAt,
        closedAt: row.closedAt,
        openedBy: this.person(row.openedByUserId, names),
        closedBy: row.closedByUserId
          ? this.person(row.closedByUserId, names)
          : null,
        openingAmount: row.openingAmount,
        expectedAmount: row.expectedAmount,
        countedAmount: row.countedAmount,
        difference: row.difference,
      })),
      total,
      query,
    );
    return page;
  }

  async get(user: AuthUser, id: number) {
    const session = await this.sessions.findOneBy({
      id,
      opticaId: opticaOf(user),
    });
    if (!session || (user.branchId && session.branchId !== user.branchId)) {
      throw new NotFoundException('Caja no encontrada');
    }
    const branch = await this.branchService.find(
      session.opticaId,
      session.branchId,
    );
    return this.describe(session, branch);
  }

  private async lockedOpen(
    manager: EntityManager,
    user: AuthUser,
    branchId: number,
  ): Promise<CashSession> {
    const session = await manager.findOne(CashSession, {
      where: { opticaId: opticaOf(user), branchId, closedAt: IsNull() },
      lock: { mode: 'pessimistic_write' },
    });
    if (!session) {
      throw conflict(
        'No hay una caja abierta en esta sucursal.',
        'CASH_CLOSED',
      );
    }
    return session;
  }

  private async totals(manager: EntityManager, session: CashSession) {
    const rows = await manager
      .createQueryBuilder(Payment, 'payment')
      .select('payment.method', 'method')
      .addSelect('COALESCE(SUM(payment.amount), 0)', 'amount')
      .addSelect('COUNT(*)', 'count')
      .where('payment.cashSessionId = :id AND payment.voidedAt IS NULL', {
        id: session.id,
      })
      .groupBy('payment.method')
      .getRawMany<{ method: PaymentMethod; amount: string; count: string }>();
    const byMethod = Object.fromEntries(
      PAYMENT_METHODS.map((method) => [method, 0]),
    ) as Record<PaymentMethod, number>;
    let paymentsCount = 0;
    for (const row of rows) {
      byMethod[row.method] = money(Number(row.amount));
      paymentsCount += Number(row.count);
    }
    const flows = await manager
      .createQueryBuilder(CashMovement, 'movement')
      .select('movement.type', 'type')
      .addSelect('COALESCE(SUM(movement.amount), 0)', 'amount')
      .where('movement.cashSessionId = :id', { id: session.id })
      .groupBy('movement.type')
      .getRawMany<{ type: 'in' | 'out'; amount: string }>();
    const flow = (type: 'in' | 'out') =>
      money(Number(flows.find((row) => row.type === type)?.amount ?? 0));
    const cashIn = flow('in');
    const cashOut = flow('out');
    return {
      byMethod,
      paymentsCount,
      paymentsTotal: money(
        Object.values(byMethod).reduce((sum, value) => sum + value, 0),
      ),
      cashIn,
      cashOut,
      expectedCash: money(
        session.openingAmount + byMethod.cash + cashIn - cashOut,
      ),
    };
  }

  private async names(ids: (number | null)[]): Promise<Map<number, string>> {
    const unique = [...new Set(ids.filter((id): id is number => id !== null))];
    if (!unique.length) return new Map();
    const found = await this.users.find({
      where: { id: In(unique) },
      select: { id: true, name: true },
    });
    return new Map(found.map((item) => [item.id, item.name]));
  }

  private person(id: number, names: Map<number, string>) {
    return { id, name: names.get(id) ?? null };
  }

  private async describe(session: CashSession, branch: Branch) {
    const manager = this.sessions.manager;
    const totals = await this.totals(manager, session);
    const [payments, movements] = await Promise.all([
      this.payments.find({
        where: { cashSessionId: session.id },
        order: { id: 'ASC' },
      }),
      this.movements.find({
        where: { cashSessionId: session.id },
        order: { id: 'ASC' },
      }),
    ]);
    const sales = payments.length
      ? await manager.find(Sale, {
          where: { id: In(payments.map((payment) => payment.saleId)) },
          select: { id: true, folio: true },
        })
      : [];
    const folios = new Map(sales.map((sale) => [sale.id, sale.folio]));
    const names = await this.names([
      session.openedByUserId,
      session.closedByUserId,
      ...movements.map((movement) => movement.userId),
      ...payments.map((payment) => payment.receivedByUserId),
    ]);
    return {
      id: session.id,
      branch: { id: branch.id, name: branch.name },
      openedAt: session.openedAt,
      closedAt: session.closedAt,
      openedBy: this.person(session.openedByUserId, names),
      closedBy: session.closedByUserId
        ? this.person(session.closedByUserId, names)
        : null,
      openingAmount: session.openingAmount,
      expectedAmount: session.expectedAmount,
      countedAmount: session.countedAmount,
      difference: session.difference,
      notes: session.notes,
      totals: {
        ...totals,
        expectedCash: session.closedAt
          ? (session.expectedAmount ?? totals.expectedCash)
          : totals.expectedCash,
      },
      payments: payments.map((payment) => ({
        id: payment.id,
        saleId: payment.saleId,
        saleFolio: folios.get(payment.saleId) ?? null,
        method: payment.method,
        amount: payment.amount,
        reference: payment.reference,
        createdAt: payment.createdAt,
        voidedAt: payment.voidedAt,
        receivedBy: this.person(payment.receivedByUserId, names),
      })),
      movements: movements.map((movement) => ({
        id: movement.id,
        type: movement.type,
        amount: movement.amount,
        reason: movement.reason,
        createdAt: movement.createdAt,
        user: this.person(movement.userId, names),
      })),
    };
  }
}
