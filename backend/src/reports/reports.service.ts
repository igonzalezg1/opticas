import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import { Branch } from '../branches/branch.entity';
import type { AuthUser } from '../common/auth';
import { money } from '../common/columns';
import { localDate } from '../common/dates';
import { opticaOf } from '../common/optica-staff';
import { LabOrder } from '../lab/lab-order.entity';
import { Reservation } from '../portal/reservation.entity';
import { whereLocalRange } from '../sales/branch-range';
import { daysBetween } from '../sales/local-time';
import { Payment, Sale, SaleItem } from '../sales/sale.entity';
import { User, UserRole } from '../users/user.entity';
import { patientFullName } from '../patients/patient.entity';
import {
  InventoryReportQueryDto,
  ProductsReportQueryDto,
  ReportRangeQueryDto,
  SalesGroup,
  SalesReportQueryDto,
} from './dto/reports.dto';

const MAX_RANGE_DAYS = 366;
const LIVE_SALE = ['open', 'paid'];

const num = (value: string | number | null | undefined) => Number(value ?? 0);

interface Scope {
  opticaId: number;
  branchIds: number[];
}

export interface GroupRow {
  key: string;
  label: string;
  sales: number;
  sold: number;
  discounts: number;
  collected: number;
  payments: number;
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Sale) private readonly sales: Repository<Sale>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(SaleItem) private readonly items: Repository<SaleItem>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(LabOrder)
    private readonly labOrders: Repository<LabOrder>,
    @InjectRepository(Reservation)
    private readonly reservations: Repository<Reservation>,
  ) {}

  async salesReport(user: AuthUser, query: SalesReportQueryDto) {
    const scope = await this.scope(user, query);
    const groupBy = query.groupBy ?? 'day';
    const sold = await this.soldBy(scope, query, groupBy);
    const collected = await this.collectedBy(scope, query, groupBy);
    const labels = await this.labels(scope, groupBy);

    const rows = new Map<string, GroupRow>();
    const row = (key: string): GroupRow => {
      let found = rows.get(key);
      if (!found) {
        found = {
          key,
          label: labels.get(key) ?? key,
          sales: 0,
          sold: 0,
          discounts: 0,
          collected: 0,
          payments: 0,
        };
        rows.set(key, found);
      }
      return found;
    };
    for (const item of sold) {
      const target = row(item.key);
      target.sales = num(item.sales);
      target.sold = money(num(item.sold));
      target.discounts = money(num(item.discounts));
    }
    for (const item of collected) {
      const target = row(item.key);
      target.collected = money(num(item.collected));
      target.payments = num(item.payments);
    }
    const breakdown = [...rows.values()].sort((a, b) =>
      groupBy === 'day' || groupBy === 'branch'
        ? a.key.localeCompare(b.key, undefined, { numeric: true })
        : b.collected + b.sold - (a.collected + a.sold),
    );

    const totals = await this.salesTotals(scope, query);
    return {
      from: query.from,
      to: query.to,
      groupBy,
      summary: {
        ...totals,
        averageTicket: totals.sales ? money(totals.sold / totals.sales) : 0,
      },
      breakdown,
    };
  }

  async productsReport(user: AuthUser, query: ProductsReportQueryDto) {
    const scope = await this.scope(user, query);
    const qb = this.items
      .createQueryBuilder('item')
      .innerJoin(Sale, 'sale', 'sale.id = item.saleId')
      .innerJoin(Branch, 'branch', 'branch.id = sale.branchId')
      .leftJoin('products', 'product', 'product.id = item.productId')
      .select('item.productId', 'productId')
      .addSelect('MAX(item.kind)', 'kind')
      .addSelect('MAX(item.description)', 'description')
      .addSelect('MAX(product.brand)', 'brand')
      .addSelect('MAX(product.model)', 'model')
      .addSelect('SUM(item.quantity)', 'units')
      .addSelect('SUM(item.total)', 'amount')
      .where('sale.opticaId = :opticaId', { opticaId: scope.opticaId })
      .andWhere('sale.status IN (:...live)', { live: LIVE_SALE })
      .andWhere('sale.branchId IN (:...branchIds)', {
        branchIds: scope.branchIds,
      })
      .groupBy('item.productId')
      .addGroupBy('CASE WHEN item.productId IS NULL THEN item.description END')
      .orderBy('SUM(item.quantity)', 'DESC')
      .addOrderBy('SUM(item.total)', 'DESC')
      .limit(query.limit ?? 20);
    whereLocalRange(qb, 'sale.createdAt', 'branch', query.from, query.to);
    const rows = await qb.getRawMany<{
      productId: number | null;
      kind: string;
      description: string;
      brand: string | null;
      model: string | null;
      units: string;
      amount: string;
    }>();
    return {
      from: query.from,
      to: query.to,
      items: rows.map((item) => ({
        productId: item.productId,
        kind: item.kind,
        description: item.description,
        brand: item.brand,
        model: item.model,
        units: num(item.units),
        amount: money(num(item.amount)),
      })),
    };
  }

  async commissions(user: AuthUser, query: ReportRangeQueryDto) {
    const scope = await this.scope(user, query);
    const qb = this.sales
      .createQueryBuilder('sale')
      .innerJoin(Branch, 'branch', 'branch.id = sale.branchId')
      .select('sale.sellerId', 'sellerId')
      .addSelect('COUNT(*)', 'sales')
      .addSelect('COALESCE(SUM(sale.total), 0)', 'sold')
      .where('sale.opticaId = :opticaId', { opticaId: scope.opticaId })
      .andWhere(`sale.status = 'paid'`)
      .andWhere('sale.branchId IN (:...branchIds)', {
        branchIds: scope.branchIds,
      })
      .groupBy('sale.sellerId');
    if (user.role === UserRole.Seller) {
      qb.andWhere('sale.sellerId = :self', { self: user.id });
    }
    whereLocalRange(qb, this.settledAt(), 'branch', query.from, query.to);
    const rows = await qb.getRawMany<{
      sellerId: number;
      sales: string;
      sold: string;
    }>();
    const sellers = rows.length
      ? await this.users.find({
          where: { id: In(rows.map((row) => row.sellerId)) },
        })
      : [];
    const byId = new Map(sellers.map((seller) => [seller.id, seller]));
    const items = rows
      .map((row) => {
        const seller = byId.get(row.sellerId);
        const rate = num(seller?.commissionRate);
        const sold = money(num(row.sold));
        return {
          seller: { id: row.sellerId, name: seller?.name ?? null },
          sales: num(row.sales),
          sold,
          commissionRate: rate,
          commission: money((sold * rate) / 100),
        };
      })
      .sort((a, b) => b.sold - a.sold);
    return {
      from: query.from,
      to: query.to,
      items,
      totals: {
        sales: items.reduce((sum, item) => sum + item.sales, 0),
        sold: money(items.reduce((sum, item) => sum + item.sold, 0)),
        commission: money(
          items.reduce((sum, item) => sum + item.commission, 0),
        ),
      },
    };
  }

  async receivables(user: AuthUser, query: ReportRangeQueryDto) {
    const scope = await this.scope(user, query);
    const qb = this.sales
      .createQueryBuilder('sale')
      .leftJoinAndSelect('sale.patient', 'patient')
      .innerJoin(Branch, 'branch', 'branch.id = sale.branchId')
      .where('sale.opticaId = :opticaId', { opticaId: scope.opticaId })
      .andWhere(`sale.status = 'open' AND sale.total > sale.paid`)
      .andWhere('sale.branchId IN (:...branchIds)', {
        branchIds: scope.branchIds,
      })
      .orderBy('sale.createdAt', 'ASC');
    whereLocalRange(qb, 'sale.createdAt', 'branch', query.from, query.to);
    const rows = await qb.getMany();
    const zones = await this.timezones(scope);
    const now = new Date();
    const items = rows.map((sale) => {
      const zone = zones.get(sale.branchId) ?? 'America/Mexico_City';
      return {
        saleId: sale.id,
        folio: sale.folio,
        branchId: sale.branchId,
        patient: sale.patient
          ? {
              id: sale.patient.id,
              name: patientFullName(sale.patient),
              phone: sale.patient.phone,
            }
          : null,
        createdAt: sale.createdAt,
        total: sale.total,
        paid: sale.paid,
        balance: money(sale.total - sale.paid),
        daysSinceSale: Math.max(
          0,
          daysBetween(localDate(sale.createdAt, zone), localDate(now, zone)),
        ),
      };
    });
    return {
      from: query.from,
      to: query.to,
      items,
      totalBalance: money(items.reduce((sum, item) => sum + item.balance, 0)),
    };
  }

  async lab(user: AuthUser, query: ReportRangeQueryDto) {
    const scope = await this.scope(user, query);
    const qb = this.labOrders
      .createQueryBuilder('lab')
      .leftJoinAndSelect('lab.patient', 'patient')
      .innerJoin(Branch, 'branch', 'branch.id = lab.branchId')
      .where('lab.opticaId = :opticaId', { opticaId: scope.opticaId })
      .andWhere('lab.branchId IN (:...branchIds)', {
        branchIds: scope.branchIds,
      });
    whereLocalRange(qb, 'lab.createdAt', 'branch', query.from, query.to);
    const orders = await qb.orderBy('lab.promisedOn', 'ASC').getMany();
    const zones = await this.timezones(scope);
    const now = new Date();
    const late = orders
      .filter((order) => {
        const zone = zones.get(order.branchId) ?? 'America/Mexico_City';
        return (
          !!order.promisedOn &&
          order.status !== 'delivered' &&
          order.status !== 'cancelled' &&
          order.promisedOn < localDate(now, zone)
        );
      })
      .map((order) => {
        const zone = zones.get(order.branchId) ?? 'America/Mexico_City';
        return {
          id: order.id,
          folio: order.folio,
          status: order.status,
          patient: order.patient ? patientFullName(order.patient) : null,
          promisedOn: order.promisedOn,
          daysLate: daysBetween(
            order.promisedOn as string,
            localDate(now, zone),
          ),
        };
      });
    const toReady = orders
      .map((order) => {
        const ready = order.history.find((event) => event.status === 'ready');
        return ready
          ? (Date.parse(ready.at) - order.createdAt.getTime()) / 86_400_000
          : null;
      })
      .filter((days): days is number => days !== null);
    const byStatus: Record<string, number> = {};
    for (const order of orders) {
      byStatus[order.status] = (byStatus[order.status] ?? 0) + 1;
    }
    return {
      from: query.from,
      to: query.to,
      total: orders.length,
      byStatus,
      lateCount: late.length,
      late,
      readyCount: toReady.length,
      averageDaysToReady: toReady.length
        ? Math.round(
            (toReady.reduce((sum, days) => sum + days, 0) / toReady.length) *
              10,
          ) / 10
        : null,
    };
  }

  async reservationsReport(user: AuthUser, query: ReportRangeQueryDto) {
    const scope = await this.scope(user, query);
    const qb = this.reservations
      .createQueryBuilder('reservation')
      .innerJoin(Branch, 'branch', 'branch.id = reservation.branchId')
      .select('reservation.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COUNT(reservation.confirmedAt)', 'confirmed')
      .where('reservation.opticaId = :opticaId', { opticaId: scope.opticaId })
      .andWhere('reservation.branchId IN (:...branchIds)', {
        branchIds: scope.branchIds,
      })
      .groupBy('reservation.status');
    whereLocalRange(
      qb,
      'reservation.createdAt',
      'branch',
      query.from,
      query.to,
    );
    const rows = await qb.getRawMany<{
      status: string;
      count: string;
      confirmed: string;
    }>();
    const count = (status: string) =>
      num(rows.find((row) => row.status === status)?.count);
    const created = rows.reduce((sum, row) => sum + num(row.count), 0);
    const sold = count('fulfilled');
    return {
      from: query.from,
      to: query.to,
      created,
      confirmed: rows.reduce((sum, row) => sum + num(row.confirmed), 0),
      sold,
      expired: count('expired'),
      rejected: count('rejected'),
      cancelled: count('cancelled'),
      pending: count('pending'),
      soldRate: created ? Math.round((sold / created) * 1000) / 10 : 0,
    };
  }

  async inventory(user: AuthUser, query: InventoryReportQueryDto) {
    const scope = await this.scope(user, query);
    const rows = await this.branches.manager
      .createQueryBuilder()
      .select('stock.branchId', 'branchId')
      .addSelect('COALESCE(SUM(stock.quantity), 0)', 'pieces')
      .addSelect('COALESCE(SUM(stock.reserved), 0)', 'reserved')
      .addSelect('COALESCE(SUM(stock.quantity * product.price), 0)', 'atPrice')
      .addSelect(
        'COALESCE(SUM(stock.quantity * COALESCE(product.cost, 0)), 0)',
        'atCost',
      )
      .from('stock', 'stock')
      .innerJoin('products', 'product', 'product.id = stock.productId')
      .where('stock.opticaId = :opticaId', { opticaId: scope.opticaId })
      .andWhere('stock.branchId IN (:...branchIds)', {
        branchIds: scope.branchIds,
      })
      .andWhere('product.active = true AND product.tracksStock = true')
      .groupBy('stock.branchId')
      .getRawMany<{
        branchId: number;
        pieces: string;
        reserved: string;
        atPrice: string;
        atCost: string;
      }>();
    const names = await this.labels(scope, 'branch');
    const items = scope.branchIds.map((branchId) => {
      const found = rows.find((row) => row.branchId === branchId);
      return {
        branchId,
        branch: names.get(String(branchId)) ?? null,
        pieces: num(found?.pieces),
        reserved: num(found?.reserved),
        valueAtPrice: money(num(found?.atPrice)),
        valueAtCost: money(num(found?.atCost)),
      };
    });
    return {
      items,
      totals: {
        pieces: items.reduce((sum, item) => sum + item.pieces, 0),
        reserved: items.reduce((sum, item) => sum + item.reserved, 0),
        valueAtPrice: money(
          items.reduce((sum, item) => sum + item.valueAtPrice, 0),
        ),
        valueAtCost: money(
          items.reduce((sum, item) => sum + item.valueAtCost, 0),
        ),
      },
    };
  }

  private async scope(
    user: AuthUser,
    query: { branchId?: number; from?: string; to?: string },
  ): Promise<Scope> {
    const opticaId = opticaOf(user);
    if (query.from && query.to) {
      if (query.to < query.from) {
        throw new BadRequestException('«to» no puede ser anterior a «from»');
      }
      if (daysBetween(query.from, query.to) + 1 > MAX_RANGE_DAYS) {
        throw new BadRequestException({
          message: `El rango máximo es de ${MAX_RANGE_DAYS} días.`,
          code: 'RANGE_TOO_LARGE',
        });
      }
    }
    const requested = user.branchId ?? query.branchId;
    const branches = await this.branches.find({
      where: requested ? { opticaId, id: requested } : { opticaId },
      select: { id: true },
      order: { id: 'ASC' },
    });
    if (requested && !branches.length) {
      throw new BadRequestException('Sucursal no encontrada');
    }
    return { opticaId, branchIds: branches.map((branch) => branch.id) };
  }

  private async timezones(scope: Scope): Promise<Map<number, string>> {
    const branches = await this.branches.findBy({ id: In(scope.branchIds) });
    return new Map(branches.map((branch) => [branch.id, branch.timezone]));
  }

  private async labels(
    scope: Scope,
    groupBy: SalesGroup,
  ): Promise<Map<string, string>> {
    if (groupBy === 'branch') {
      const branches = await this.branches.findBy({
        id: In(scope.branchIds),
      });
      return new Map(branches.map((item) => [String(item.id), item.name]));
    }
    if (groupBy === 'seller') {
      const users = await this.users.findBy({ opticaId: scope.opticaId });
      return new Map(users.map((item) => [String(item.id), item.name]));
    }
    return new Map();
  }

  private settledAt(): string {
    return `COALESCE((SELECT MAX(p."createdAt") FROM payments p WHERE p."saleId" = sale.id AND p."voidedAt" IS NULL), sale."createdAt")`;
  }

  private liveSales(
    scope: Scope,
    query: ReportRangeQueryDto,
  ): SelectQueryBuilder<Sale> {
    const qb = this.sales
      .createQueryBuilder('sale')
      .innerJoin(Branch, 'branch', 'branch.id = sale.branchId')
      .where('sale.opticaId = :opticaId', { opticaId: scope.opticaId })
      .andWhere('sale.status IN (:...live)', { live: LIVE_SALE })
      .andWhere('sale.branchId IN (:...branchIds)', {
        branchIds: scope.branchIds,
      });
    return whereLocalRange(
      qb,
      'sale.createdAt',
      'branch',
      query.from,
      query.to,
    );
  }

  private livePayments(
    scope: Scope,
    query: ReportRangeQueryDto,
  ): SelectQueryBuilder<Payment> {
    const qb = this.payments
      .createQueryBuilder('payment')
      .innerJoin(Branch, 'branch', 'branch.id = payment.branchId')
      .innerJoin(Sale, 'sale', 'sale.id = payment.saleId')
      .where('payment.opticaId = :opticaId', { opticaId: scope.opticaId })
      .andWhere('payment.voidedAt IS NULL')
      .andWhere('payment.branchId IN (:...branchIds)', {
        branchIds: scope.branchIds,
      });
    return whereLocalRange(
      qb,
      'payment.createdAt',
      'branch',
      query.from,
      query.to,
    );
  }

  private async salesTotals(scope: Scope, query: ReportRangeQueryDto) {
    const sold = await this.liveSales(scope, query)
      .select('COUNT(*)', 'sales')
      .addSelect('COALESCE(SUM(sale.total), 0)', 'sold')
      .addSelect('COALESCE(SUM(sale.discount), 0)', 'saleDiscounts')
      .getRawOne<{ sales: string; sold: string; saleDiscounts: string }>();
    const itemDiscounts = await this.liveSales(scope, query)
      .innerJoin(SaleItem, 'item', 'item.saleId = sale.id')
      .select('COALESCE(SUM(item.discount), 0)', 'discounts')
      .getRawOne<{ discounts: string }>();
    const collected = await this.livePayments(scope, query)
      .select('COALESCE(SUM(payment.amount), 0)', 'collected')
      .getRawOne<{ collected: string }>();
    return {
      sales: num(sold?.sales),
      sold: money(num(sold?.sold)),
      collected: money(num(collected?.collected)),
      discounts: money(
        num(sold?.saleDiscounts) + num(itemDiscounts?.discounts),
      ),
    };
  }

  private async soldBy(
    scope: Scope,
    query: ReportRangeQueryDto,
    groupBy: SalesGroup,
  ) {
    if (groupBy === 'method') return [];
    const key = this.saleKey(groupBy);
    const base = this.liveSales(scope, query)
      .select(key, 'key')
      .addSelect('COUNT(*)', 'sales')
      .addSelect('COALESCE(SUM(sale.total), 0)', 'sold')
      .addSelect('COALESCE(SUM(sale.discount), 0)', 'discounts')
      .groupBy(key);
    const perSale = await base.getRawMany<{
      key: string;
      sales: string;
      sold: string;
      discounts: string;
    }>();
    const lines = await this.liveSales(scope, query)
      .innerJoin(SaleItem, 'item', 'item.saleId = sale.id')
      .select(key, 'key')
      .addSelect('COALESCE(SUM(item.discount), 0)', 'discounts')
      .groupBy(key)
      .getRawMany<{ key: string; discounts: string }>();
    const lineDiscounts = new Map(lines.map((l) => [l.key, num(l.discounts)]));
    return perSale.map((row) => ({
      ...row,
      discounts: num(row.discounts) + (lineDiscounts.get(row.key) ?? 0),
    }));
  }

  private async collectedBy(
    scope: Scope,
    query: ReportRangeQueryDto,
    groupBy: SalesGroup,
  ) {
    const key = {
      day: `to_char(payment."createdAt" AT TIME ZONE branch."timezone", 'YYYY-MM-DD')`,
      branch: 'CAST(payment.branchId AS text)',
      seller: 'CAST(sale.sellerId AS text)',
      method: 'payment.method',
    }[groupBy];
    return this.livePayments(scope, query)
      .select(key, 'key')
      .addSelect('COALESCE(SUM(payment.amount), 0)', 'collected')
      .addSelect('COUNT(*)', 'payments')
      .groupBy(key)
      .getRawMany<{ key: string; collected: string; payments: string }>();
  }

  private saleKey(groupBy: SalesGroup): string {
    return {
      day: `to_char(sale."createdAt" AT TIME ZONE branch."timezone", 'YYYY-MM-DD')`,
      branch: 'CAST(sale.branchId AS text)',
      seller: 'CAST(sale.sellerId AS text)',
      method: `'method'`,
    }[groupBy];
  }
}
