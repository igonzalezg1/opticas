import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { BranchesService } from '../branches/branches.service';
import type { AuthUser } from '../common/auth';
import { addDays, localDate } from '../common/dates';
import { opticaOf } from '../common/optica-staff';
import { Page, toPage, pageOf } from '../common/pagination';
import { ProspectsService } from '../crm/prospects.service';
import type { LensDetail, Prescription } from '../exams/prescription';
import { FilesService } from '../files/files.service';
import { InboxService } from '../inbox/inbox.service';
import { StockService } from '../inventory/stock.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Optica } from '../opticas/optica.entity';
import { Patient, patientFullName } from '../patients/patient.entity';
import { RealtimeService } from '../realtime/realtime.service';
import { toPrescription } from '../sales/dto/clinical.dto';
import { scheduleWarrantyFollowUps } from '../sales/delivery';
import { likePattern } from '../sales/branch-range';
import { Sale, SaleItem } from '../sales/sale.entity';
import { User, UserRole } from '../users/user.entity';
import { Branch } from '../branches/branch.entity';
import {
  CreateLabOrderDto,
  LabBoardQueryDto,
  LabStatusDto,
  ListLabOrdersQueryDto,
  UpdateLabOrderDto,
} from './dto/lab.dto';
import {
  LAB_ORDER_STATUSES,
  LabOrder,
  LabOrderStatus,
} from './lab-order.entity';
import { FolioService } from '../core/folio.service';

const FLOW: LabOrderStatus[] = [
  'ordered',
  'in_lab',
  'beveling',
  'ready',
  'delivered',
];
const CLOSED: LabOrderStatus[] = ['delivered', 'cancelled'];
const PICKUP_REMINDER_DAYS = 3;

interface ReadyNotice {
  to: string;
  name: string;
  subject: string;
  body: string;
  refId: number;
}

export interface NewLabOrder {
  sale: Pick<Sale, 'id' | 'opticaId' | 'branchId' | 'patientId'>;
  userId: number;
  prescription: Prescription | null;
  labName?: string | null;
  promisedOn?: string | null;
  frameDescription?: string | null;
  notes?: string | null;
  lensDetail?: LensDetail | null;
}

const personName = (patient: Patient | null | undefined) =>
  patient ? patientFullName(patient) : null;

@Injectable()
export class LabService {
  constructor(
    @InjectRepository(LabOrder) private readonly orders: Repository<LabOrder>,
    @InjectRepository(Sale) private readonly sales: Repository<Sale>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    private readonly folios: FolioService,
    private readonly stock: StockService,
    private readonly prospects: ProspectsService,
    private readonly notifications: NotificationsService,
    private readonly branchService: BranchesService,
    private readonly files: FilesService,
    private readonly realtime: RealtimeService,
    private readonly inbox: InboxService,
  ) {}

  announce(
    manager: EntityManager | undefined,
    order: Pick<
      LabOrder,
      'id' | 'folio' | 'saleId' | 'opticaId' | 'branchId' | 'status'
    >,
  ): void {
    this.realtime.publish(
      {
        type: 'lab.updated',
        data: {
          labOrderId: order.id,
          folio: order.folio,
          saleId: order.saleId,
          branchId: order.branchId,
          status: order.status,
        },
        audience: {
          kind: 'optica',
          opticaId: order.opticaId,
          branchId: order.branchId,
        },
      },
      manager,
    );
  }

  async createForSale(
    manager: EntityManager,
    input: NewLabOrder,
  ): Promise<LabOrder> {
    if (!input.prescription) {
      throw new BadRequestException({
        message: 'La orden de laboratorio necesita la receta.',
        code: 'PRESCRIPTION_REQUIRED',
      });
    }
    const { sale } = input;
    const folio = await this.folios.next(
      manager,
      sale.opticaId,
      sale.branchId,
      'lab',
    );
    const order = await manager.save(
      manager.create(LabOrder, {
        opticaId: sale.opticaId,
        branchId: sale.branchId,
        folio,
        saleId: sale.id,
        patientId: sale.patientId,
        status: 'ordered',
        labName: input.labName ?? null,
        prescription: input.prescription,
        lensDetail: input.lensDetail ?? {},
        frameDescription: input.frameDescription ?? null,
        promisedOn: input.promisedOn ?? null,
        notes: input.notes ?? null,
        history: [
          {
            status: 'ordered',
            at: new Date().toISOString(),
            userId: input.userId,
          },
        ],
      }),
    );
    this.announce(manager, order);
    await this.inbox.notifyStaff(
      manager,
      {
        opticaId: order.opticaId,
        branchId: order.branchId,
        roles: [UserRole.Lab, UserRole.Owner],
        exceptUserId: input.userId,
      },
      {
        type: 'lab.new',
        title: `Orden de laboratorio ${folio}`,
        body: `Llegó la orden ${folio}${order.promisedOn ? ` para entregar el ${order.promisedOn}` : ''}.`,
        refType: 'lab_order',
        refId: order.id,
        data: { branchId: order.branchId, saleId: order.saleId },
      },
    );
    return order;
  }

  async createManual(user: AuthUser, dto: CreateLabOrderDto) {
    const opticaId = opticaOf(user);
    const id = await this.stock.transaction(async (manager) => {
      const sale = await manager.findOne(Sale, {
        where: { id: dto.saleId, opticaId },
      });
      if (!sale || (user.branchId && sale.branchId !== user.branchId)) {
        throw new NotFoundException('Venta no encontrada');
      }
      if (sale.status === 'quote' || sale.status === 'cancelled') {
        throw new ConflictException({
          message:
            'No se puede mandar a laboratorio una cotización o una venta cancelada.',
          code: 'SALE_NOT_ORDERABLE',
        });
      }
      const items = await manager.find(SaleItem, {
        where: { saleId: sale.id },
        order: { id: 'ASC' },
      });
      const frame = items.find(
        (item) => item.kind === 'frame' || item.kind === 'sunglasses',
      );
      const lens = items.find((item) => item.kind === 'lens');
      const prescription = dto.prescription
        ? toPrescription(dto.prescription)
        : sale.prescription;
      if (prescription && !sale.examId && !sale.prescriptionFileId) {
        throw new BadRequestException({
          message:
            'Adjunta la foto o el PDF de la receta firmada a la venta: la receta se capturó a mano.',
          code: 'PRESCRIPTION_FILE_REQUIRED',
        });
      }
      const order = await this.createForSale(manager, {
        sale,
        userId: user.id,
        prescription,
        labName: dto.labName,
        promisedOn: dto.promisedOn,
        frameDescription: dto.frameDescription ?? frame?.description ?? null,
        notes: dto.notes,
        lensDetail: dto.lensDetail ?? lens?.lensDetail ?? null,
      });
      return order.id;
    });
    return this.get(user, id);
  }

  async list(
    user: AuthUser,
    query: ListLabOrdersQueryDto,
  ): Promise<Page<ReturnType<LabService['summary']>>> {
    const opticaId = opticaOf(user);
    const { skip, limit } = pageOf(query);
    const qb = this.orders
      .createQueryBuilder('lab')
      .innerJoinAndSelect('lab.sale', 'sale')
      .leftJoinAndSelect('lab.patient', 'patient')
      .innerJoin(Branch, 'branch', 'branch.id = lab.branchId')
      .where('lab.opticaId = :opticaId', { opticaId });
    const branchId = user.branchId ?? query.branchId;
    if (branchId) qb.andWhere('lab.branchId = :branchId', { branchId });
    if (query.status) {
      qb.andWhere('lab.status = :status', { status: query.status });
    }
    if (query.late) qb.andWhere(this.lateSql(), { closed: CLOSED });
    const text = query.q?.trim();
    if (text) {
      qb.andWhere(
        `(lab.folio ILIKE :q OR sale.folio ILIKE :q
          OR (patient.firstName || ' ' || patient.lastName) ILIKE :q)`,
        { q: likePattern(text) },
      );
    }
    const [rows, total] = await qb
      .orderBy('lab.createdAt', 'DESC')
      .addOrderBy('lab.id', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    const zones = await this.timezones(opticaId);
    return toPage(
      rows.map((row) => this.summary(row, zones.get(row.branchId))),
      total,
      query,
    );
  }

  async board(user: AuthUser, query: LabBoardQueryDto) {
    const opticaId = opticaOf(user);
    const branchId = user.branchId ?? query.branchId;
    const qb = this.orders
      .createQueryBuilder('lab')
      .innerJoin(Branch, 'branch', 'branch.id = lab.branchId')
      .select('lab.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect(`COUNT(*) FILTER (WHERE ${this.lateSql()})`, 'late')
      .where('lab.opticaId = :opticaId', { opticaId })
      .setParameter('closed', CLOSED)
      .groupBy('lab.status');
    if (branchId) qb.andWhere('lab.branchId = :branchId', { branchId });
    const rows = await qb.getRawMany<{
      status: LabOrderStatus;
      count: string;
      late: string;
    }>();
    const counts = Object.fromEntries(
      LAB_ORDER_STATUSES.map((status) => [status, 0]),
    ) as Record<LabOrderStatus, number>;
    let late = 0;
    for (const row of rows) {
      counts[row.status] = Number(row.count);
      late += Number(row.late);
    }
    return { counts, late };
  }

  async get(user: AuthUser, id: number) {
    const order = await this.find(user, id, ['patient', 'sale']);
    const [zones, users] = await Promise.all([
      this.timezones(order.opticaId),
      this.users.find({
        where: {
          id: In([
            ...new Set(
              order.history
                .map((event) => event.userId)
                .filter((value): value is number => value !== null),
            ),
          ]),
        },
        select: { id: true, name: true },
      }),
    ]);
    const names = new Map(users.map((item) => [item.id, item.name]));
    const optica = await this.opticas.findOneByOrFail({ id: order.opticaId });
    const branch = await this.branches.findOneByOrFail({ id: order.branchId });
    const phone = order.patient?.phone ?? null;
    const files = await this.files.references([
      order.sale?.prescriptionFileId ?? null,
    ]);
    return {
      ...this.summary(order, zones.get(order.branchId)),
      branch: { id: branch.id, name: branch.name },
      prescription: order.prescription,
      prescriptionFile: files.get(order.sale?.prescriptionFileId ?? '') ?? null,
      lensDetail: order.lensDetail,
      notes: order.notes,
      sale: {
        id: order.sale?.id ?? order.saleId,
        folio: order.sale?.folio ?? null,
        status: order.sale?.status ?? null,
        total: order.sale?.total ?? 0,
        paid: order.sale?.paid ?? 0,
        balance: order.sale ? order.sale.total - order.sale.paid : 0,
      },
      history: order.history.map((event) => ({
        ...event,
        userName: event.userId ? (names.get(event.userId) ?? null) : null,
      })),
      whatsappLink: phone
        ? NotificationsService.whatsappLink(
            phone,
            this.readyMessage(
              optica.name,
              order.folio,
              order.patient?.firstName,
            ),
          )
        : null,
    };
  }

  async update(user: AuthUser, id: number, dto: UpdateLabOrderDto) {
    const order = await this.find(user, id);
    if (CLOSED.includes(order.status)) {
      throw new ConflictException({
        message: 'La orden ya está entregada o cancelada.',
        code: 'LAB_ORDER_CLOSED',
      });
    }
    if (dto.labName !== undefined) order.labName = dto.labName?.trim() || null;
    if (dto.promisedOn !== undefined) order.promisedOn = dto.promisedOn;
    if (dto.notes !== undefined) order.notes = dto.notes?.trim() || null;
    if (dto.frameDescription !== undefined) {
      order.frameDescription = dto.frameDescription?.trim() || null;
    }
    if (dto.lensDetail !== undefined) order.lensDetail = dto.lensDetail;
    await this.orders.save(order);
    this.announce(undefined, order);
    return this.get(user, id);
  }

  async changeStatus(user: AuthUser, id: number, dto: LabStatusDto) {
    const opticaId = opticaOf(user);
    const notice = await this.stock.transaction(async (manager) => {
      const order = await manager.findOne(LabOrder, {
        where: { id, opticaId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order || (user.branchId && order.branchId !== user.branchId)) {
        throw new NotFoundException('Orden de laboratorio no encontrada');
      }
      this.assertTransition(user, order.status, dto.status);
      const now = new Date();
      order.status = dto.status;
      order.history = [
        ...order.history,
        {
          status: dto.status,
          at: now.toISOString(),
          userId: user.id,
          note: dto.note?.trim() || null,
        },
      ];
      const branch = await manager.findOneByOrFail(Branch, {
        id: order.branchId,
      });
      let message: ReadyNotice | null = null;
      if (dto.status === 'ready') {
        message = await this.onReady(manager, order, branch, now);
      }
      await manager.save(order);
      this.announce(manager, order);
      if (dto.status === 'ready') {
        await this.inbox.notifyStaff(
          manager,
          {
            opticaId,
            branchId: order.branchId,
            roles: [UserRole.Owner, UserRole.Seller],
            exceptUserId: user.id,
          },
          {
            type: 'lab.ready',
            title: `Trabajo listo ${order.folio}`,
            body: `El trabajo ${order.folio} ya está listo para entregar al cliente.`,
            refType: 'lab_order',
            refId: order.id,
            data: { branchId: order.branchId, saleId: order.saleId },
          },
        );
      }
      if (dto.status === 'delivered') {
        await this.onDelivered(manager, order, branch, now);
      }
      if (dto.status === 'cancelled') {
        await this.prospects.closeFollowUps(
          manager,
          opticaId,
          'lab_order',
          order.id,
        );
      }
      return message;
    });
    if (notice) {
      await this.notifications.email({
        opticaId,
        ...notice,
        refType: 'lab_order',
      });
    }
    return this.get(user, id);
  }

  private assertTransition(
    user: AuthUser,
    from: LabOrderStatus,
    to: LabOrderStatus,
  ): void {
    const invalid = (message: string, code = 'INVALID_TRANSITION') =>
      new ConflictException({ message, code });
    if (from === to) throw invalid('La orden ya está en ese estado.');
    if (from === 'cancelled') {
      throw invalid('La orden está cancelada.', 'LAB_ORDER_CLOSED');
    }
    if (user.role === UserRole.Owner) return;
    if (to === 'cancelled') {
      if (from === 'delivered') {
        throw invalid('Una orden entregada no se puede cancelar.');
      }
      return;
    }
    if (FLOW.indexOf(to) < FLOW.indexOf(from)) {
      throw invalid('Solo el dueño puede regresar una orden de estado.');
    }
  }

  private readyMessage(
    opticaName: string,
    folio: string,
    firstName?: string | null,
  ): string {
    return `Hola${firstName ? ` ${firstName}` : ''}, tu trabajo ${folio} ya está listo para recoger en ${opticaName}.`;
  }

  private async onReady(
    manager: EntityManager,
    order: LabOrder,
    branch: Branch,
    now: Date,
  ): Promise<ReadyNotice | null> {
    const optica = await manager.findOneByOrFail(Optica, {
      id: order.opticaId,
    });
    const patient = order.patientId
      ? await manager.findOneBy(Patient, {
          id: order.patientId,
          opticaId: order.opticaId,
        })
      : null;
    if (!patient) return null;
    await this.prospects.scheduleFollowUp(manager, {
      opticaId: order.opticaId,
      branchId: order.branchId,
      patientId: patient.id,
      type: 'pickup',
      dueOn: addDays(localDate(now, branch.timezone), PICKUP_REMINDER_DAYS),
      note: `Trabajo ${order.folio} listo sin recoger`,
      refType: 'lab_order',
      refId: order.id,
    });
    if (!patient.email) return null;
    order.notifiedAt = now;
    return {
      to: patient.email,
      name: patientFullName(patient),
      subject: `Tus lentes ya están listos en ${optica.name}`,
      body: `Tus lentes del pedido ${order.folio} ya están listos en ${optica.name}, sucursal ${branch.name}. Puedes pasar por ellos en el horario de la sucursal.`,
      refId: order.id,
    };
  }

  private async onDelivered(
    manager: EntityManager,
    order: LabOrder,
    branch: Branch,
    now: Date,
  ) {
    await this.prospects.closeFollowUps(
      manager,
      order.opticaId,
      'lab_order',
      order.id,
    );
    const siblings = await manager.findBy(LabOrder, { saleId: order.saleId });
    const open = siblings.filter((item) => item.status !== 'cancelled');
    if (!open.every((item) => item.status === 'delivered')) return;
    const sale = await manager.findOne(Sale, {
      where: { id: order.saleId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!sale || sale.deliveredAt) return;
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
  }

  private lateSql(): string {
    return `(lab.promisedOn < (now() AT TIME ZONE branch.timezone)::date AND lab.status NOT IN (:...closed))`;
  }

  private async find(
    user: AuthUser,
    id: number,
    relations: ('patient' | 'sale')[] = [],
  ): Promise<LabOrder> {
    const order = await this.orders.findOne({
      where: { id, opticaId: opticaOf(user) },
      relations,
    });
    if (!order || (user.branchId && order.branchId !== user.branchId)) {
      throw new NotFoundException('Orden de laboratorio no encontrada');
    }
    return order;
  }

  private async timezones(opticaId: number): Promise<Map<number, string>> {
    const list = await this.branchService.ofOptica(opticaId);
    return new Map(list.map((branch) => [branch.id, branch.timezone]));
  }

  private summary(order: LabOrder, timezone = 'America/Mexico_City') {
    const late =
      !!order.promisedOn &&
      !CLOSED.includes(order.status) &&
      order.promisedOn < localDate(new Date(), timezone);
    return {
      id: order.id,
      folio: order.folio,
      status: order.status,
      branchId: order.branchId,
      saleId: order.saleId,
      saleFolio: order.sale?.folio ?? null,
      patient: order.patient
        ? {
            id: order.patient.id,
            name: personName(order.patient),
            phone: order.patient.phone,
          }
        : null,
      labName: order.labName,
      frameDescription: order.frameDescription,
      promisedOn: order.promisedOn,
      late,
      notifiedAt: order.notifiedAt,
      createdAt: order.createdAt,
    };
  }
}
