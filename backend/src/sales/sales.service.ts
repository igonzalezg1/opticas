import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Repository } from 'typeorm';
import { completePickups } from '../appointments/pickup';
import { Branch } from '../branches/branch.entity';
import { BranchesService } from '../branches/branches.service';
import { CashSession } from '../cash/cash-session.entity';
import type { AuthUser } from '../common/auth';
import { money, splitTax } from '../common/columns';
import { addMonths, localDate } from '../common/dates';
import { canSeeBranch } from '../common/branch-scope';
import { opticaOf } from '../common/optica-staff';
import { Page, pageOf, toPage } from '../common/pagination';
import { FolioService } from '../core/folio.service';
import { ProspectsService } from '../crm/prospects.service';
import { Exam } from '../exams/exam.entity';
import { FilesService } from '../files/files.service';
import type { Prescription } from '../exams/prescription';
import { Product } from '../inventory/product.entity';
import { StockService } from '../inventory/stock.service';
import { Invoice } from '../invoices/invoice.entity';
import { LabOrder } from '../lab/lab-order.entity';
import { LabService } from '../lab/lab.service';
import { Optica } from '../opticas/optica.entity';
import { Patient, patientFullName } from '../patients/patient.entity';
import { announceAppointment, announceReservation } from '../realtime/announce';
import { RealtimeService } from '../realtime/realtime.service';
import {
  ACTIVE_RESERVATION_STATUSES,
  Reservation,
} from '../portal/reservation.entity';
import { User, UserRole } from '../users/user.entity';
import { likePattern, whereLocalRange } from './branch-range';
import { scheduleWarrantyFollowUps } from './delivery';
import { toPrescription } from './dto/clinical.dto';
import {
  ConvertSaleDto,
  CreateSaleDto,
  DeliverSaleDto,
  LabOrderInputDto,
  ListSalesQueryDto,
  PaymentDto,
  SaleItemDto,
  UpdateSaleDto,
} from './dto/sale.dto';
import { localDateTime } from './local-time';
import { Payment, Sale, SaleItem } from './sale.entity';

type ItemDraft = Omit<SaleItem, 'id' | 'saleId' | 'sale'>;

interface SettleContext {
  user: AuthUser;
  branch: Branch;
  sale: Sale;
  items: SaleItem[];
  reservation: Reservation | null;
  payments: PaymentDto[];
  labOrder?: LabOrderInputDto;
}

const bad = (message: string, code?: string) =>
  new BadRequestException(code ? { message, code } : message);
const conflict = (message: string, code: string) =>
  new ConflictException({ message, code });

const SELLING_ROLES = [UserRole.Owner, UserRole.Seller, UserRole.Cashier];

@Injectable()
export class SalesService {
  constructor(
    @InjectRepository(Sale) private readonly sales: Repository<Sale>,
    @InjectRepository(SaleItem) private readonly items: Repository<SaleItem>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    @InjectRepository(LabOrder)
    private readonly labOrders: Repository<LabOrder>,
    @InjectRepository(Invoice) private readonly invoices: Repository<Invoice>,
    @InjectRepository(Reservation)
    private readonly reservations: Repository<Reservation>,
    private readonly branchService: BranchesService,
    private readonly folios: FolioService,
    private readonly stock: StockService,
    private readonly prospects: ProspectsService,
    private readonly labs: LabService,
    private readonly files: FilesService,
    private readonly realtime: RealtimeService,
  ) {}

  async create(user: AuthUser, dto: CreateSaleDto) {
    const opticaId = opticaOf(user);
    if (dto.status === 'quote') {
      if (dto.payments?.length) {
        throw bad('Una cotización no recibe pagos.', 'QUOTE_NO_PAYMENTS');
      }
      if (dto.labOrder) {
        throw bad(
          'Una cotización no genera orden de laboratorio.',
          'QUOTE_NO_LAB_ORDER',
        );
      }
      if (dto.reservationId) {
        throw bad(
          'Una cotización no puede vender un apartado.',
          'QUOTE_NO_RESERVATION',
        );
      }
    }
    const sellerId = await this.resolveSeller(user, dto.sellerId);
    const saleId = await this.stock.transaction(async (manager) => {
      const reservation = dto.reservationId
        ? await this.activeReservation(manager, opticaId, dto.reservationId)
        : null;
      const branch = await this.branchService.resolve(
        user,
        dto.branchId ?? reservation?.branchId,
      );
      if (reservation && reservation.branchId !== branch.id) {
        throw bad(
          'El apartado es de otra sucursal.',
          'RESERVATION_BRANCH_MISMATCH',
        );
      }
      if (
        reservation &&
        !dto.items.some((item) => item.productId === reservation.productId)
      ) {
        throw bad(
          'La venta debe incluir la pieza apartada.',
          'RESERVATION_ITEM_MISSING',
        );
      }
      const clinical = await this.resolveClinical(manager, user, {
        patientId: dto.patientId ?? reservation?.patientId ?? undefined,
        examId: dto.examId,
        prescription: dto.prescription && toPrescription(dto.prescription),
      });
      if (dto.status === 'sale' && dto.labOrder && !clinical.prescription) {
        throw this.prescriptionRequired();
      }
      const prescriptionFileId = await this.resolveFile(
        manager,
        user,
        dto.prescriptionFileId,
      );
      if (dto.status === 'sale') {
        this.assertSignedPrescription(clinical, prescriptionFileId);
      }
      const drafts = await this.draftItems(manager, user, dto.items);
      const totals = this.totals(drafts, dto.discount ?? 0);
      const folio = await this.folios.next(
        manager,
        opticaId,
        branch.id,
        dto.status,
      );
      const sale = await manager.save(
        manager.create(Sale, {
          opticaId,
          branchId: branch.id,
          folio,
          patientId: clinical.patientId,
          sellerId,
          status: dto.status === 'quote' ? 'quote' : 'open',
          discount: totals.discount,
          total: totals.total,
          paid: 0,
          examId: clinical.examId,
          prescription: clinical.prescription,
          prescriptionFileId,
          reservationId: reservation?.id ?? null,
          notes: dto.notes?.trim() || null,
          items: drafts.map((draft) => manager.create(SaleItem, draft)),
        }),
      );
      if (dto.status === 'sale') {
        await this.settle(manager, {
          user,
          branch,
          sale,
          items: sale.items ?? [],
          reservation,
          payments: dto.payments ?? [],
          labOrder: dto.labOrder,
        });
      }
      this.announce(manager, sale);
      return sale.id;
    });
    return this.detail(user, saleId);
  }

  async convert(user: AuthUser, id: number, dto: ConvertSaleDto) {
    const opticaId = opticaOf(user);
    await this.stock.transaction(async (manager) => {
      const sale = await this.lockedSale(manager, user, id);
      if (sale.status !== 'quote') {
        throw conflict(
          'Solo una cotización se convierte en venta.',
          'NOT_A_QUOTE',
        );
      }
      const branch = await manager.findOneByOrFail(Branch, {
        id: sale.branchId,
      });
      const items = await manager.find(SaleItem, {
        where: { saleId: sale.id },
        order: { id: 'ASC' },
      });
      if (dto.labOrder && !sale.prescription) {
        throw this.prescriptionRequired();
      }
      sale.prescriptionFileId =
        (await this.resolveFile(manager, user, dto.prescriptionFileId)) ??
        sale.prescriptionFileId;
      this.assertSignedPrescription(sale, sale.prescriptionFileId);
      sale.folio = await this.folios.next(manager, opticaId, branch.id, 'sale');
      sale.status = 'open';
      await manager.save(sale);
      await manager.update(Sale, { id: sale.id }, { createdAt: new Date() });
      await this.settle(manager, {
        user,
        branch,
        sale,
        items,
        reservation: null,
        payments: dto.payments ?? [],
        labOrder: dto.labOrder,
      });
      this.announce(manager, sale);
    });
    return this.detail(user, id);
  }

  async update(user: AuthUser, id: number, dto: UpdateSaleDto) {
    await this.stock.transaction(async (manager) => {
      const sale = await this.lockedSale(manager, user, id);
      const editsQuote =
        dto.items !== undefined ||
        dto.discount !== undefined ||
        dto.patientId !== undefined ||
        dto.prescription !== undefined ||
        dto.examId !== undefined;
      if (editsQuote && sale.status !== 'quote') {
        throw conflict(
          'Solo una cotización se puede modificar; a una venta solo se le cambian las notas.',
          'SALE_LOCKED',
        );
      }
      if (dto.notes !== undefined) sale.notes = dto.notes.trim() || null;
      if (dto.prescriptionFileId !== undefined) {
        sale.prescriptionFileId = await this.resolveFile(
          manager,
          user,
          dto.prescriptionFileId,
        );
        if (sale.status !== 'quote') {
          this.assertSignedPrescription(sale, sale.prescriptionFileId);
        }
      }
      if (editsQuote) {
        if (
          dto.patientId !== undefined ||
          dto.examId !== undefined ||
          dto.prescription !== undefined
        ) {
          const clinical = await this.resolveClinical(manager, user, {
            patientId: dto.patientId ?? sale.patientId ?? undefined,
            examId: dto.examId,
            prescription: dto.prescription && toPrescription(dto.prescription),
            keepPrescription: sale.prescription,
          });
          sale.patientId = clinical.patientId;
          sale.examId = clinical.examId ?? sale.examId;
          sale.prescription = clinical.prescription;
        }
        const current =
          dto.items === undefined
            ? await manager.find(SaleItem, { where: { saleId: sale.id } })
            : null;
        const drafts = dto.items
          ? await this.draftItems(manager, user, dto.items)
          : (current ?? []);
        const totals = this.totals(drafts, dto.discount ?? sale.discount);
        sale.discount = totals.discount;
        sale.total = totals.total;
        if (dto.items) {
          await manager.delete(SaleItem, { saleId: sale.id });
          await manager.save(
            drafts.map((draft) =>
              manager.create(SaleItem, { ...draft, saleId: sale.id }),
            ),
          );
        }
      }
      await manager.save(sale);
      this.announce(manager, sale);
    });
    return this.detail(user, id);
  }

  async addPayment(user: AuthUser, id: number, dto: PaymentDto) {
    await this.stock.transaction(async (manager) => {
      const sale = await this.lockedSale(manager, user, id);
      if (sale.status === 'quote') {
        throw conflict(
          'Una cotización no recibe pagos; conviértela en venta.',
          'QUOTE_NO_PAYMENTS',
        );
      }
      if (sale.status === 'cancelled') {
        throw conflict('La venta está cancelada.', 'SALE_CANCELLED');
      }
      await this.recordPayments(manager, user, sale, [dto]);
      await manager.save(sale);
      this.announce(manager, sale);
    });
    return this.detail(user, id);
  }

  async voidPayment(user: AuthUser, id: number, paymentId: number) {
    await this.stock.transaction(async (manager) => {
      const sale = await this.lockedSale(manager, user, id);
      if (sale.status === 'cancelled') {
        throw conflict('La venta está cancelada.', 'SALE_CANCELLED');
      }
      const payment = await manager.findOne(Payment, {
        where: { id: paymentId, saleId: sale.id, opticaId: sale.opticaId },
      });
      if (!payment) throw new NotFoundException('Pago no encontrado');
      if (payment.voidedAt) {
        throw conflict('El pago ya está anulado.', 'PAYMENT_VOIDED');
      }
      payment.voidedAt = new Date();
      await manager.save(payment);
      await this.refreshPaid(manager, sale);
      await manager.save(sale);
      this.announce(manager, sale);
    });
    return this.detail(user, id);
  }

  async deliver(user: AuthUser, id: number, dto: DeliverSaleDto) {
    if (dto.force && user.role !== UserRole.Owner) {
      throw new ForbiddenException('Solo el dueño puede entregar con saldo');
    }
    await this.stock.transaction(async (manager) => {
      const sale = await this.lockedSale(manager, user, id);
      if (sale.status === 'quote' || sale.status === 'cancelled') {
        throw conflict(
          'Solo se entrega una venta vigente.',
          'SALE_NOT_DELIVERABLE',
        );
      }
      if (sale.deliveredAt) {
        throw conflict('La venta ya se entregó.', 'ALREADY_DELIVERED');
      }
      if (money(sale.total - sale.paid) > 0 && !dto.force) {
        throw conflict('La venta tiene saldo pendiente.', 'BALANCE_PENDING');
      }
      const branch = await manager.findOneByOrFail(Branch, {
        id: sale.branchId,
      });
      const now = new Date();
      sale.deliveredAt = now;
      await manager.save(sale);
      const items = await manager.findBy(SaleItem, { saleId: sale.id });
      await scheduleWarrantyFollowUps(
        manager,
        this.prospects,
        sale,
        items,
        now,
        branch.timezone,
      );
      this.announce(manager, sale);
    });
    return this.detail(user, id);
  }

  async cancel(user: AuthUser, id: number, reason: string) {
    const opticaId = opticaOf(user);
    await this.stock.transaction(async (manager) => {
      const sale = await this.lockedSale(manager, user, id);
      if (sale.status === 'cancelled') {
        throw conflict('La venta ya está cancelada.', 'ALREADY_CANCELLED');
      }
      const invoiced = await manager.countBy(Invoice, {
        saleId: sale.id,
        status: 'stamped',
      });
      if (invoiced) {
        throw conflict(
          'La venta tiene una factura vigente; cancela la factura primero.',
          'INVOICED',
        );
      }
      const now = new Date();
      if (sale.status !== 'quote') {
        const items = await manager.find(SaleItem, {
          where: { saleId: sale.id },
          order: { productId: 'ASC' },
        });
        for (const item of items) {
          if (!item.productId) continue;
          await this.stock.add(
            manager,
            {
              opticaId,
              branchId: sale.branchId,
              productId: item.productId,
              quantity: item.quantity,
              userId: user.id,
              note: `Cancelación ${sale.folio}`,
              refType: 'sale',
              refId: sale.id,
            },
            'return',
          );
        }
        await manager.update(
          Payment,
          { saleId: sale.id, voidedAt: IsNull() },
          { voidedAt: now },
        );
        const orders = await manager.findBy(LabOrder, { saleId: sale.id });
        for (const order of orders) {
          if (order.status === 'delivered' || order.status === 'cancelled') {
            continue;
          }
          order.status = 'cancelled';
          order.history = [
            ...order.history,
            {
              status: 'cancelled',
              at: now.toISOString(),
              userId: user.id,
              note: `Venta cancelada: ${reason.trim()}`,
            },
          ];
          await manager.save(order);
          await this.prospects.closeFollowUps(
            manager,
            opticaId,
            'lab_order',
            order.id,
          );
          this.labs.announce(manager, order);
        }
      }
      sale.status = 'cancelled';
      sale.paid = 0;
      sale.cancelledAt = now;
      sale.cancelReason = reason.trim();
      await manager.save(sale);
      this.announce(manager, sale);
    });
    return this.detail(user, id);
  }

  async list(
    user: AuthUser,
    query: ListSalesQueryDto,
  ): Promise<Page<ReturnType<SalesService['summary']>>> {
    const opticaId = opticaOf(user);
    const { skip, limit } = pageOf(query);
    const qb = this.sales
      .createQueryBuilder('sale')
      .leftJoinAndSelect('sale.patient', 'patient')
      .innerJoin(Branch, 'branch', 'branch.id = sale.branchId')
      .where('sale.opticaId = :opticaId', { opticaId });
    const branchId = user.branchId ?? query.branchId;
    if (branchId) qb.andWhere('sale.branchId = :branchId', { branchId });
    if (query.status) {
      qb.andWhere('sale.status = :status', { status: query.status });
    }
    if (query.patientId) {
      qb.andWhere('sale.patientId = :patientId', {
        patientId: query.patientId,
      });
    }
    if (query.sellerId) {
      qb.andWhere('sale.sellerId = :sellerId', { sellerId: query.sellerId });
    }
    if (query.withBalance) {
      qb.andWhere(`sale.status = 'open' AND sale.total > sale.paid`);
    }
    whereLocalRange(qb, 'sale.createdAt', 'branch', query.from, query.to);
    const text = query.q?.trim();
    if (text) {
      const digits = text.replace(/\D/g, '');
      qb.andWhere(
        `(sale.folio ILIKE :q
          OR (patient.firstName || ' ' || patient.lastName) ILIKE :q
          ${digits.length >= 3 ? 'OR patient.phone LIKE :digits' : ''})`,
        { q: likePattern(text), digits: `%${digits}%` },
      );
    }
    const [rows, total] = await qb
      .orderBy('sale.createdAt', 'DESC')
      .addOrderBy('sale.id', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    const sellers = await this.names(rows.map((row) => row.sellerId));
    return toPage(
      rows.map((row) => this.summary(row, sellers.get(row.sellerId) ?? null)),
      total,
      query,
    );
  }

  async detail(user: AuthUser, id: number) {
    const sale = await this.find(user, id);
    const [items, payments, orders, invoice, reservation, branch, files] =
      await Promise.all([
        this.items.find({ where: { saleId: id }, order: { id: 'ASC' } }),
        this.payments.find({ where: { saleId: id }, order: { id: 'ASC' } }),
        this.labOrders.find({ where: { saleId: id }, order: { id: 'ASC' } }),
        this.invoices.findOne({
          where: { saleId: id, status: 'stamped' },
          order: { id: 'DESC' },
        }),
        this.reservations.findOne({
          where: [{ saleId: id }, { id: sale.reservationId ?? -1 }],
        }),
        this.branches.findOneByOrFail({ id: sale.branchId }),
        this.files.references([sale.prescriptionFileId]),
      ]);
    const names = await this.names([
      sale.sellerId,
      ...payments.map((payment) => payment.receivedByUserId),
    ]);
    return {
      ...this.summary(sale, names.get(sale.sellerId) ?? null),
      branch: { id: branch.id, name: branch.name, timezone: branch.timezone },
      examId: sale.examId,
      prescription: sale.prescription,
      prescriptionFile: files.get(sale.prescriptionFileId ?? '') ?? null,
      notes: sale.notes,
      deliveredAt: sale.deliveredAt,
      cancelledAt: sale.cancelledAt,
      cancelReason: sale.cancelReason,
      subtotal: money(items.reduce((sum, item) => sum + item.total, 0)),
      discount: sale.discount,
      items: items.map((item) => ({
        id: item.id,
        productId: item.productId,
        kind: item.kind,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount,
        total: item.total,
        lensDetail: item.lensDetail,
        warrantyMonths: item.warrantyMonths,
      })),
      payments: payments.map((payment) => ({
        id: payment.id,
        method: payment.method,
        amount: payment.amount,
        reference: payment.reference,
        cashSessionId: payment.cashSessionId,
        createdAt: payment.createdAt,
        voidedAt: payment.voidedAt,
        receivedBy: {
          id: payment.receivedByUserId,
          name: names.get(payment.receivedByUserId) ?? null,
        },
      })),
      labOrders: orders.map((order) => ({
        id: order.id,
        folio: order.folio,
        status: order.status,
        promisedOn: order.promisedOn,
        labName: order.labName,
      })),
      invoice: invoice
        ? {
            id: invoice.id,
            series: invoice.series,
            folio: invoice.folio,
            uuid: invoice.uuid,
            status: invoice.status,
            stampedAt: invoice.stampedAt,
          }
        : null,
      reservation: reservation
        ? {
            id: reservation.id,
            code: reservation.code,
            status: reservation.status,
          }
        : null,
    };
  }

  async ticket(user: AuthUser, id: number) {
    const sale = await this.find(user, id);
    const [items, payments, branch, optica, patient] = await Promise.all([
      this.items.find({ where: { saleId: id }, order: { id: 'ASC' } }),
      this.payments.find({
        where: { saleId: id, voidedAt: IsNull() },
        order: { id: 'ASC' },
      }),
      this.branches.findOneByOrFail({ id: sale.branchId }),
      this.opticas.findOneByOrFail({ id: sale.opticaId }),
      sale.patientId
        ? this.sales.manager.findOneBy(Patient, { id: sale.patientId })
        : null,
    ]);
    const names = await this.names([sale.sellerId]);
    return {
      optica: {
        name: optica.name,
        phone: optica.phone,
        rfc: optica.fiscal?.rfc ?? null,
        legalName: optica.fiscal?.legalName ?? null,
      },
      branch: {
        name: branch.name,
        street: branch.street,
        neighborhood: branch.neighborhood,
        city: branch.city,
        state: branch.state,
        postalCode: branch.postalCode,
        phone: branch.phone,
        timezone: branch.timezone,
      },
      folio: sale.folio,
      status: sale.status,
      date: localDateTime(sale.createdAt, branch.timezone),
      seller: names.get(sale.sellerId) ?? null,
      patient: patient ? patientFullName(patient) : null,
      items: items.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount,
        total: item.total,
      })),
      subtotal: money(items.reduce((sum, item) => sum + item.total, 0)),
      discount: sale.discount,
      total: sale.total,
      tax: splitTax(sale.total),
      payments: payments.map((payment) => ({
        method: payment.method,
        amount: payment.amount,
        reference: payment.reference,
      })),
      paid: sale.paid,
      balance: money(sale.total - sale.paid),
    };
  }

  private summary(sale: Sale, sellerName: string | null) {
    return {
      id: sale.id,
      folio: sale.folio,
      status: sale.status,
      branchId: sale.branchId,
      createdAt: sale.createdAt,
      deliveredAt: sale.deliveredAt,
      total: sale.total,
      paid: sale.paid,
      balance: sale.status === 'cancelled' ? 0 : money(sale.total - sale.paid),
      patient: sale.patient
        ? {
            id: sale.patient.id,
            name: patientFullName(sale.patient),
            phone: sale.patient.phone,
          }
        : null,
      seller: { id: sale.sellerId, name: sellerName },
    };
  }

  private async find(user: AuthUser, id: number): Promise<Sale> {
    const sale = await this.sales.findOne({
      where: { id, opticaId: opticaOf(user) },
      relations: { patient: true },
    });
    if (!sale || (user.branchId && sale.branchId !== user.branchId)) {
      throw new NotFoundException('Venta no encontrada');
    }
    return sale;
  }

  private async lockedSale(
    manager: EntityManager,
    user: AuthUser,
    id: number,
  ): Promise<Sale> {
    const sale = await manager.findOne(Sale, {
      where: { id, opticaId: opticaOf(user) },
      lock: { mode: 'pessimistic_write' },
    });
    if (!sale || (user.branchId && sale.branchId !== user.branchId)) {
      throw new NotFoundException('Venta no encontrada');
    }
    return sale;
  }

  private async names(ids: number[]): Promise<Map<number, string>> {
    const unique = [...new Set(ids)];
    const found = await this.users.find({
      where: { id: In(unique) },
      select: { id: true, name: true },
    });
    return new Map(found.map((item) => [item.id, item.name]));
  }

  private announce(manager: EntityManager, sale: Sale): void {
    this.realtime.publish(
      {
        type: 'sale.updated',
        data: {
          saleId: sale.id,
          folio: sale.folio,
          branchId: sale.branchId,
          status: sale.status,
        },
        audience: {
          kind: 'optica',
          opticaId: sale.opticaId,
          branchId: sale.branchId,
        },
      },
      manager,
    );
  }

  /** `null` limpia el archivo; un id debe ser de un archivo que esa persona pueda leer. */
  private async resolveFile(
    manager: EntityManager,
    user: AuthUser,
    fileId: string | null | undefined,
  ): Promise<string | null> {
    if (!fileId) return null;
    await this.files.assertOwned(user, fileId, manager);
    return fileId;
  }

  /** La receta capturada a mano (sin examen de la óptica) exige el archivo de la receta firmada. */
  private assertSignedPrescription(
    sale: Pick<Sale, 'prescription' | 'examId'>,
    fileId: string | null,
  ): void {
    if (sale.prescription && !sale.examId && !fileId) {
      throw bad(
        'Adjunta la foto o el PDF de la receta firmada: la receta se capturó a mano.',
        'PRESCRIPTION_FILE_REQUIRED',
      );
    }
  }

  private prescriptionRequired() {
    return bad(
      'La orden de laboratorio necesita la receta de la venta.',
      'PRESCRIPTION_REQUIRED',
    );
  }

  private async resolveSeller(
    user: AuthUser,
    requested?: number,
  ): Promise<number> {
    if (!requested || requested === user.id) return user.id;
    if (user.role !== UserRole.Owner && user.role !== UserRole.Cashier) {
      throw new ForbiddenException(
        'Solo el dueño o la caja venden a nombre de otra persona',
      );
    }
    const seller = await this.users.findOneBy({
      id: requested,
      opticaId: opticaOf(user),
      active: true,
    });
    if (
      !seller ||
      !SELLING_ROLES.includes(seller.role) ||
      (user.branchId &&
        seller.role !== UserRole.Owner &&
        seller.branchId !== user.branchId)
    ) {
      throw bad('Ese vendedor no existe en tu óptica.');
    }
    return seller.id;
  }

  private async resolveClinical(
    manager: EntityManager,
    user: AuthUser,
    input: {
      patientId?: number;
      examId?: number;
      prescription?: Prescription;
      keepPrescription?: Prescription | null;
    },
  ): Promise<{
    patientId: number | null;
    examId: number | null;
    prescription: Prescription | null;
  }> {
    const opticaId = opticaOf(user);
    let patientId = input.patientId ?? null;
    if (patientId) {
      const patient = await manager.findOneBy(Patient, {
        id: patientId,
        opticaId,
      });
      if (!patient || !canSeeBranch(user, patient.branchId)) {
        throw new NotFoundException('Paciente no encontrado');
      }
    }
    let prescription = input.prescription ?? input.keepPrescription ?? null;
    let examId: number | null = null;
    if (input.examId) {
      const exam = await manager.findOneBy(Exam, {
        id: input.examId,
        opticaId,
      });
      if (!exam || !canSeeBranch(user, exam.branchId)) {
        throw new NotFoundException('Examen no encontrado');
      }
      if (patientId && exam.patientId !== patientId) {
        throw bad('El examen es de otro paciente.');
      }
      patientId = exam.patientId;
      examId = exam.id;
      if (!input.prescription) prescription = exam.prescription;
    }
    return { patientId, examId, prescription };
  }

  private async activeReservation(
    manager: EntityManager,
    opticaId: number,
    id: number,
  ): Promise<Reservation> {
    const reservation = await manager.findOne(Reservation, {
      where: { id, opticaId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!reservation) throw new NotFoundException('Apartado no encontrado');
    if (!ACTIVE_RESERVATION_STATUSES.includes(reservation.status)) {
      throw conflict('El apartado ya no está vigente.', 'RESERVATION_INACTIVE');
    }
    return reservation;
  }

  private async draftItems(
    manager: EntityManager,
    user: AuthUser,
    dtos: SaleItemDto[],
  ): Promise<ItemDraft[]> {
    const opticaId = opticaOf(user);
    const productIds = [
      ...new Set(dtos.flatMap((dto) => (dto.productId ? [dto.productId] : []))),
    ];
    const products = new Map(
      (productIds.length
        ? await manager.findBy(Product, { id: In(productIds), opticaId })
        : []
      ).map((product) => [product.id, product]),
    );
    const drafts: ItemDraft[] = [];
    for (const dto of dtos) {
      let kind = dto.kind;
      let description = dto.description?.trim();
      let unitPrice = dto.unitPrice;
      if (dto.productId) {
        const product = products.get(dto.productId);
        if (!product) throw new NotFoundException('Producto no encontrado');
        if (!product.active) {
          throw conflict(
            `${product.name} está desactivado.`,
            'PRODUCT_INACTIVE',
          );
        }
        if (
          unitPrice !== undefined &&
          unitPrice !== product.price &&
          user.role !== UserRole.Owner
        ) {
          throw new ForbiddenException(
            'Solo el dueño puede cambiar el precio; da un descuento.',
          );
        }
        kind = product.kind;
        description = description || product.name;
        unitPrice ??= product.price;
      } else if (!kind || !description || unitPrice === undefined) {
        throw bad(
          'Una partida libre necesita tipo, descripción y precio.',
          'ITEM_INCOMPLETE',
        );
      }
      const gross = money(dto.quantity * unitPrice);
      const discount = money(dto.discount ?? 0);
      if (discount > gross) {
        throw bad(`El descuento de «${description}» excede su importe.`);
      }
      drafts.push({
        productId: dto.productId ?? null,
        kind,
        description,
        quantity: dto.quantity,
        unitPrice,
        discount,
        total: money(gross - discount),
        lensDetail: dto.lensDetail ?? null,
        warrantyMonths: dto.warrantyMonths ?? null,
      });
    }
    return drafts;
  }

  private totals(items: Pick<SaleItem, 'total'>[], discount: number) {
    const sum = money(items.reduce((acc, item) => acc + item.total, 0));
    const applied = money(discount);
    if (applied > sum) {
      throw bad('El descuento no puede exceder el importe de la venta.');
    }
    return { discount: applied, total: money(sum - applied) };
  }

  private async settle(manager: EntityManager, ctx: SettleContext) {
    const { user, branch, sale, items, reservation } = ctx;
    const opticaId = sale.opticaId;
    await this.moveStock(manager, ctx);
    if (reservation) {
      await manager.update(
        Reservation,
        { id: reservation.id },
        {
          status: 'fulfilled',
          saleId: sale.id,
          resolvedAt: new Date(),
          resolvedByUserId: user.id,
        },
      );
      const pickups = await completePickups(manager, reservation.id);
      announceReservation(this.realtime, manager, reservation, 'fulfilled');
      for (const pickup of pickups) {
        announceAppointment(this.realtime, manager, pickup);
      }
      await this.prospects.closeFollowUps(
        manager,
        opticaId,
        'reservation',
        reservation.id,
      );
    }
    await this.recordPayments(manager, user, sale, ctx.payments);
    await manager.save(sale);
    if (sale.patientId) {
      await this.prospects.markAsPatient(manager, sale.patientId);
      if (items.some((item) => item.kind === 'contact_lens')) {
        await this.prospects.scheduleFollowUp(manager, {
          opticaId,
          branchId: branch.id,
          patientId: sale.patientId,
          type: 'contact_lens_refill',
          dueOn: addMonths(localDate(new Date(), branch.timezone), 3),
          note: `Reposición de lentes de contacto (${sale.folio})`,
          refType: 'sale',
          refId: sale.id,
        });
      }
    }
    if (ctx.labOrder) {
      const frame = items.find(
        (item) => item.kind === 'frame' || item.kind === 'sunglasses',
      );
      const lens = items.find((item) => item.kind === 'lens');
      await this.labs.createForSale(manager, {
        sale,
        userId: user.id,
        prescription: sale.prescription,
        labName: ctx.labOrder.labName,
        promisedOn: ctx.labOrder.promisedOn,
        frameDescription:
          ctx.labOrder.frameDescription ?? frame?.description ?? null,
        notes: ctx.labOrder.notes,
        lensDetail: ctx.labOrder.lensDetail ?? lens?.lensDetail ?? null,
      });
    }
  }

  private async moveStock(manager: EntityManager, ctx: SettleContext) {
    const { user, sale, reservation } = ctx;
    const base = {
      opticaId: sale.opticaId,
      branchId: sale.branchId,
      userId: user.id,
      refType: 'sale',
      refId: sale.id,
    };
    let reservedLeft = reservation?.quantity ?? 0;
    const ordered = ctx.items
      .filter((item) => item.productId)
      .sort((a, b) => (a.productId as number) - (b.productId as number));
    for (const item of ordered) {
      const productId = item.productId as number;
      let freeQuantity = item.quantity;
      if (reservation && productId === reservation.productId && reservedLeft) {
        const fromReservation = Math.min(item.quantity, reservedLeft);
        await this.stock.sellReserved(manager, {
          ...base,
          productId,
          quantity: fromReservation,
          note: `Apartado ${reservation.code}`,
        });
        reservedLeft -= fromReservation;
        freeQuantity -= fromReservation;
      }
      if (freeQuantity > 0) {
        await this.stock.remove(
          manager,
          { ...base, productId, quantity: freeQuantity },
          'sale',
        );
      }
    }
    if (reservation && reservedLeft > 0) {
      await this.stock.release(manager, {
        ...base,
        productId: reservation.productId,
        quantity: reservedLeft,
        refType: 'reservation',
        refId: reservation.id,
      });
    }
  }

  private async recordPayments(
    manager: EntityManager,
    user: AuthUser,
    sale: Sale,
    dtos: PaymentDto[],
  ) {
    if (!dtos.length) return;
    const session = await manager.findOne(CashSession, {
      where: { branchId: sale.branchId, closedAt: IsNull() },
      lock: { mode: 'pessimistic_read' },
    });
    if (!session && dtos.some((dto) => dto.method === 'cash')) {
      throw conflict(
        'Abre la caja de la sucursal para cobrar en efectivo.',
        'CASH_CLOSED',
      );
    }
    const incoming = money(dtos.reduce((sum, dto) => sum + dto.amount, 0));
    const balance = money(sale.total - sale.paid);
    if (incoming > balance) {
      throw bad(
        `El pago excede el saldo de la venta ($${balance.toFixed(2)}).`,
        'PAYMENT_EXCEEDS_BALANCE',
      );
    }
    await manager.save(
      dtos.map((dto) =>
        manager.create(Payment, {
          opticaId: sale.opticaId,
          branchId: sale.branchId,
          saleId: sale.id,
          cashSessionId: session?.id ?? null,
          method: dto.method,
          amount: money(dto.amount),
          reference: dto.reference?.trim() || null,
          receivedByUserId: user.id,
          voidedAt: null,
        }),
      ),
    );
    await this.refreshPaid(manager, sale);
  }

  private async refreshPaid(manager: EntityManager, sale: Sale) {
    const row = await manager
      .createQueryBuilder(Payment, 'payment')
      .select('COALESCE(SUM(payment.amount), 0)', 'paid')
      .where('payment.saleId = :saleId AND payment.voidedAt IS NULL', {
        saleId: sale.id,
      })
      .getRawOne<{ paid: string }>();
    sale.paid = money(Number(row?.paid ?? 0));
    sale.status = sale.paid >= sale.total ? 'paid' : 'open';
  }
}
