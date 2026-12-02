import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { Branch } from '../branches/branch.entity';
import type { AuthUser } from '../common/auth';
import { money, splitTax } from '../common/columns';
import { opticaOf } from '../common/optica-staff';
import { pageOf, toPage } from '../common/pagination';
import { FolioService } from '../core/folio.service';
import { StockService } from '../inventory/stock.service';
import { Optica } from '../opticas/optica.entity';
import { Patient } from '../patients/patient.entity';
import { likePattern, whereLocalRange } from '../sales/branch-range';
import { localDateTime } from '../sales/local-time';
import { Payment, Sale, SaleItem } from '../sales/sale.entity';
import type { PaymentMethod } from '../sales/sale.entity';
import { CreateInvoiceDto, ListInvoicesQueryDto } from './dto/invoice.dto';
import { Invoice } from './invoice.entity';
import {
  CFDI_USES,
  descriptionOf,
  PAYMENT_FORMS,
  PAYMENT_METHODS_SAT,
  TAX_REGIMES,
} from './sat-catalogs';

export const SIMULATED_LEGEND =
  'Factura simulada: todavía no hay un proveedor de timbrado (PAC) contratado; este folio fiscal no tiene validez ante el SAT.';

const FORM_BY_METHOD: Record<PaymentMethod, string> = {
  cash: '01',
  transfer: '03',
  card: '04',
  msi: '04',
  other: '99',
};

const conflict = (message: string, code: string) =>
  new ConflictException({ message, code });

@Injectable()
export class InvoicesService {
  constructor(
    @InjectRepository(Invoice) private readonly invoices: Repository<Invoice>,
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    private readonly folios: FolioService,
    private readonly stock: StockService,
  ) {}

  catalogs() {
    return {
      taxRegimes: TAX_REGIMES,
      cfdiUses: CFDI_USES,
      paymentForms: PAYMENT_FORMS,
      paymentMethods: PAYMENT_METHODS_SAT,
    };
  }

  async create(user: AuthUser, dto: CreateInvoiceDto) {
    const opticaId = opticaOf(user);
    const optica = await this.opticas.findOneByOrFail({ id: opticaId });
    if (!optica.fiscal) {
      throw conflict(
        'Captura los datos fiscales de tu óptica antes de facturar.',
        'FISCAL_REQUIRED',
      );
    }
    const issuer = optica.fiscal;
    const id = await this.stock.transaction(async (manager) => {
      const sale = await manager.findOne(Sale, {
        where: { id: dto.saleId, opticaId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!sale || (user.branchId && sale.branchId !== user.branchId)) {
        throw new NotFoundException('Venta no encontrada');
      }
      if (sale.status === 'quote' || sale.status === 'cancelled') {
        throw conflict(
          'Solo se factura una venta vigente.',
          'SALE_NOT_INVOICEABLE',
        );
      }
      if (
        await manager.existsBy(Invoice, { saleId: sale.id, status: 'stamped' })
      ) {
        throw conflict(
          'La venta ya tiene una factura vigente.',
          'ALREADY_INVOICED',
        );
      }
      const patient = sale.patientId
        ? await manager.findOneBy(Patient, { id: sale.patientId, opticaId })
        : null;
      const receiver = dto.receiver ?? patient?.fiscal ?? null;
      if (!receiver) {
        throw new BadRequestException({
          message: 'Captura los datos fiscales del receptor.',
          code: 'RECEIVER_REQUIRED',
        });
      }
      const normalized = {
        rfc: receiver.rfc.toUpperCase(),
        legalName: receiver.legalName.trim(),
        taxRegime: receiver.taxRegime,
        cfdiUse: receiver.cfdiUse,
        postalCode: receiver.postalCode,
      };
      const payments = await manager.find(Payment, {
        where: { saleId: sale.id },
      });
      const live = payments.filter((payment) => !payment.voidedAt);
      const settled = sale.status === 'paid';
      const paymentMethod = dto.paymentMethod ?? (settled ? 'PUE' : 'PPD');
      const paymentForm =
        dto.paymentForm ??
        (paymentMethod === 'PPD' ? '99' : this.dominantForm(live));
      const { subtotal, tax } = splitTax(sale.total);
      const folio = await this.folios.next(manager, opticaId, 0, 'invoice');
      const invoice = await manager.save(
        manager.create(Invoice, {
          opticaId,
          branchId: sale.branchId,
          saleId: sale.id,
          status: 'stamped',
          series: 'F',
          folio,
          uuid: randomUUID(),
          issuer,
          receiver: normalized,
          paymentForm,
          paymentMethod,
          subtotal,
          tax,
          total: sale.total,
          simulated: true,
        }),
      );
      if (dto.saveReceiver && patient) {
        patient.fiscal = normalized;
        await manager.save(patient);
      }
      return invoice.id;
    });
    return this.get(user, id);
  }

  async list(user: AuthUser, query: ListInvoicesQueryDto) {
    const opticaId = opticaOf(user);
    const { skip, limit } = pageOf(query);
    const qb = this.invoices
      .createQueryBuilder('invoice')
      .innerJoinAndSelect('invoice.sale', 'sale')
      .innerJoin(Branch, 'branch', 'branch.id = invoice.branchId')
      .where('invoice.opticaId = :opticaId', { opticaId });
    if (user.branchId) {
      qb.andWhere('invoice.branchId = :branchId', { branchId: user.branchId });
    }
    if (query.status) {
      qb.andWhere('invoice.status = :status', { status: query.status });
    }
    whereLocalRange(qb, 'invoice.stampedAt', 'branch', query.from, query.to);
    const text = query.q?.trim();
    if (text) {
      qb.andWhere(
        `(invoice.folio ILIKE :q OR sale.folio ILIKE :q
          OR CAST(invoice.uuid AS text) ILIKE :q
          OR invoice.receiver ->> 'rfc' ILIKE :q
          OR invoice.receiver ->> 'legalName' ILIKE :q)`,
        { q: likePattern(text) },
      );
    }
    const [rows, total] = await qb
      .orderBy('invoice.stampedAt', 'DESC')
      .addOrderBy('invoice.id', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    return toPage(
      rows.map((row) => ({
        id: row.id,
        series: row.series,
        folio: row.folio,
        uuid: row.uuid,
        status: row.status,
        saleId: row.saleId,
        saleFolio: row.sale?.folio ?? null,
        receiver: { rfc: row.receiver.rfc, legalName: row.receiver.legalName },
        total: row.total,
        paymentMethod: row.paymentMethod,
        simulated: row.simulated,
        stampedAt: row.stampedAt,
        cancelledAt: row.cancelledAt,
      })),
      total,
      query,
    );
  }

  async get(user: AuthUser, id: number) {
    const invoice = await this.find(user, id);
    const [sale, branch, items] = await Promise.all([
      this.invoices.manager.findOneByOrFail(Sale, { id: invoice.saleId }),
      this.branches.findOneByOrFail({ id: invoice.branchId }),
      this.invoices.manager.find(SaleItem, {
        where: { saleId: invoice.saleId },
        order: { id: 'ASC' },
      }),
    ]);
    return {
      id: invoice.id,
      status: invoice.status,
      series: invoice.series,
      folio: invoice.folio,
      uuid: invoice.uuid,
      simulated: invoice.simulated,
      legend: invoice.simulated ? SIMULATED_LEGEND : null,
      stampedAt: invoice.stampedAt,
      stampedLocal: localDateTime(invoice.stampedAt, branch.timezone),
      cancelledAt: invoice.cancelledAt,
      cancelReason: invoice.cancelReason,
      sale: { id: sale.id, folio: sale.folio },
      branch: {
        id: branch.id,
        name: branch.name,
        postalCode: branch.postalCode,
      },
      issuer: {
        ...invoice.issuer,
        taxRegimeName: descriptionOf(TAX_REGIMES, invoice.issuer.taxRegime),
      },
      receiver: {
        ...invoice.receiver,
        taxRegimeName: descriptionOf(TAX_REGIMES, invoice.receiver.taxRegime),
        cfdiUseName: descriptionOf(CFDI_USES, invoice.receiver.cfdiUse),
      },
      paymentForm: invoice.paymentForm,
      paymentFormName: descriptionOf(PAYMENT_FORMS, invoice.paymentForm),
      paymentMethod: invoice.paymentMethod,
      paymentMethodName: descriptionOf(
        PAYMENT_METHODS_SAT,
        invoice.paymentMethod,
      ),
      concepts: items.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount,
        amount: item.total,
        ...splitTax(item.total),
      })),
      saleDiscount: sale.discount,
      subtotal: invoice.subtotal,
      tax: invoice.tax,
      total: invoice.total,
    };
  }

  async cancel(user: AuthUser, id: number, reason: string) {
    const invoice = await this.find(user, id);
    const result = await this.invoices.update(
      { id: invoice.id, status: 'stamped' },
      {
        status: 'cancelled',
        cancelledAt: new Date(),
        cancelReason: reason.trim(),
      },
    );
    if (!result.affected) {
      throw conflict('La factura ya está cancelada.', 'ALREADY_CANCELLED');
    }
    return this.get(user, id);
  }

  private dominantForm(payments: Payment[]): string {
    if (!payments.length) return '99';
    const totals = new Map<string, number>();
    for (const payment of payments) {
      const form = FORM_BY_METHOD[payment.method];
      totals.set(form, money((totals.get(form) ?? 0) + payment.amount));
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }

  private async find(user: AuthUser, id: number): Promise<Invoice> {
    const invoice = await this.invoices.findOneBy({
      id,
      opticaId: opticaOf(user),
    });
    if (!invoice || (user.branchId && invoice.branchId !== user.branchId)) {
      throw new NotFoundException('Factura no encontrada');
    }
    return invoice;
  }
}
