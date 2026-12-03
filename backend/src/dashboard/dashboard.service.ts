import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, IsNull, Not, Repository } from 'typeorm';
import { Appointment } from '../appointments/appointment.entity';
import { BranchesService } from '../branches/branches.service';
import { CashSession } from '../cash/cash-session.entity';
import type { AuthUser } from '../common/auth';
import { money } from '../common/columns';
import { localDate, localRange } from '../common/dates';
import { opticaOf } from '../common/optica-staff';
import { FollowUp } from '../crm/follow-up.entity';
import { Stock } from '../inventory/stock.entity';
import { LabOrder } from '../lab/lab-order.entity';
import { patientFullName } from '../patients/patient.entity';
import { Reservation } from '../portal/reservation.entity';
import { Payment, Sale } from '../sales/sale.entity';
import { UserRole } from '../users/user.entity';

const APPOINTMENT_PREVIEW = 10;
const RESTOCK_PREVIEW = 5;
const PENDING_LAB_STATUSES = ['ordered', 'in_lab', 'beveling', 'ready'];

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Appointment)
    private readonly appointments: Repository<Appointment>,
    @InjectRepository(Sale) private readonly sales: Repository<Sale>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Reservation)
    private readonly reservations: Repository<Reservation>,
    @InjectRepository(LabOrder)
    private readonly labOrders: Repository<LabOrder>,
    @InjectRepository(FollowUp)
    private readonly followUps: Repository<FollowUp>,
    @InjectRepository(Stock) private readonly stock: Repository<Stock>,
    @InjectRepository(CashSession)
    private readonly cashSessions: Repository<CashSession>,
    private readonly branches: BranchesService,
  ) {}

  async overview(user: AuthUser, branchId: number | undefined) {
    const opticaId = opticaOf(user);
    const branch = await this.branches.resolve(user, branchId);
    const today = localDate(new Date(), branch.timezone);
    const { start, end } = localRange(today, today, branch.timezone);
    const inToday = Between(start, new Date(end.getTime() - 1));
    const seesMoney =
      user.role === UserRole.Owner || user.role === UserRole.Cashier;
    const where = { opticaId, branchId: branch.id };

    const pendingFollowUps = () =>
      this.followUps
        .createQueryBuilder('followUp')
        .innerJoin('followUp.patient', 'patient')
        .where('followUp.opticaId = :opticaId', { opticaId })
        .andWhere(`followUp.status = 'pending' AND patient.active = true`)
        .andWhere(
          user.branchId
            ? 'followUp.branchId = :branchId'
            : '(followUp.branchId = :branchId OR followUp.branchId IS NULL)',
          { branchId: branch.id },
        );
    const lowStock = () =>
      this.stock
        .createQueryBuilder('stock')
        .innerJoin('stock.product', 'product')
        .where('stock.opticaId = :opticaId AND stock.branchId = :branchId', {
          opticaId,
          branchId: branch.id,
        })
        .andWhere('product.active = true AND product.tracksStock = true')
        .andWhere('stock.minQuantity > 0')
        .andWhere('stock.quantity - stock.reserved <= stock.minQuantity');

    const [
      todayAppointments,
      appointmentsCount,
      salesCount,
      collected,
      reservationsToConfirm,
      labReady,
      labOverdue,
      followUpsToday,
      followUpsOverdue,
      restockCount,
      restockItems,
      cash,
    ] = await Promise.all([
      this.appointments.find({
        where: { ...where, startsAt: inToday, status: Not('cancelled') },
        relations: { patient: true },
        order: { startsAt: 'ASC', id: 'ASC' },
        take: APPOINTMENT_PREVIEW,
      }),
      this.appointments.countBy({
        ...where,
        startsAt: inToday,
        status: Not('cancelled'),
      }),
      this.sales.countBy({
        ...where,
        createdAt: inToday,
        status: In(['open', 'paid']),
      }),
      seesMoney
        ? this.payments
            .createQueryBuilder('payment')
            .select('COALESCE(SUM(payment.amount), 0)', 'total')
            .where('payment.opticaId = :opticaId', { opticaId })
            .andWhere('payment.branchId = :branchId', { branchId: branch.id })
            .andWhere('payment.voidedAt IS NULL')
            .andWhere(
              'payment.createdAt >= :start AND payment.createdAt < :end',
              {
                start,
                end,
              },
            )
            .getRawOne<{ total: string }>()
        : Promise.resolve(null),
      this.reservations.countBy({ ...where, status: 'pending' }),
      this.labOrders.countBy({ ...where, status: 'ready' }),
      this.labOrders
        .createQueryBuilder('lab')
        .where('lab.opticaId = :opticaId AND lab.branchId = :branchId', {
          opticaId,
          branchId: branch.id,
        })
        .andWhere('lab.status IN (:...statuses)', {
          statuses: PENDING_LAB_STATUSES,
        })
        .andWhere('lab.promisedOn < :today', { today })
        .getCount(),
      pendingFollowUps()
        .andWhere('followUp.dueOn = :today', { today })
        .getCount(),
      pendingFollowUps()
        .andWhere('followUp.dueOn < :today', { today })
        .getCount(),
      lowStock().getCount(),
      lowStock()
        .select('stock.productId', 'productId')
        .addSelect('product.name', 'name')
        .addSelect('stock.quantity - stock.reserved', 'available')
        .addSelect('stock.minQuantity', 'minQuantity')
        .orderBy('available', 'ASC')
        .addOrderBy('stock.productId', 'ASC')
        .limit(RESTOCK_PREVIEW)
        .getRawMany<{
          productId: number;
          name: string;
          available: number;
          minQuantity: number;
        }>(),
      this.cashSessions.findOneBy({ ...where, closedAt: IsNull() }),
    ]);

    return {
      date: today,
      timezone: branch.timezone,
      branch: { id: branch.id, name: branch.name },
      appointments: {
        count: appointmentsCount,
        items: todayAppointments.map((appointment) => ({
          id: appointment.id,
          startsAt: appointment.startsAt,
          endsAt: appointment.endsAt,
          type: appointment.type,
          status: appointment.status,
          patientName: appointment.patient
            ? patientFullName(appointment.patient)
            : appointment.customerName,
        })),
      },
      sales: {
        count: salesCount,
        collected: collected ? money(Number(collected.total)) : null,
      },
      reservationsToConfirm,
      lab: { ready: labReady, overdue: labOverdue },
      followUps: { today: followUpsToday, overdue: followUpsOverdue },
      restock: {
        count: restockCount,
        items: restockItems.map((item) => ({
          productId: Number(item.productId),
          name: item.name,
          available: Number(item.available),
          minQuantity: Number(item.minQuantity),
        })),
      },
      cash: {
        open: !!cash,
        openedAt: cash?.openedAt ?? null,
      },
    };
  }
}
