import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Appointment } from '../appointments/appointment.entity';
import { AppointmentsService } from '../appointments/appointments.service';
import { ACTIVE_PICKUP_STATUSES, cancelPickups } from '../appointments/pickup';
import { Branch } from '../branches/branch.entity';
import { localDate } from '../common/dates';
import { InboxService } from '../inbox/inbox.service';
import { StockService } from '../inventory/stock.service';
import { NotificationsService } from '../notifications/notifications.service';
import { announceAppointment, announceReservation } from '../realtime/announce';
import { RealtimeService } from '../realtime/realtime.service';
import { UserRole } from '../users/user.entity';
import { ACTIVE_RESERVATION_STATUSES, Reservation } from './reservation.entity';
import { PickupAppointment, ReservationsService } from './reservations.service';

const PICKUP_MINUTES = 30;
const FRONT_DESK = [UserRole.Owner, UserRole.Seller];

const closed = () =>
  new ConflictException({
    message: 'Este apartado ya no está activo.',
    code: 'RESERVATION_CLOSED',
  });

const toPickup = (appointment: Appointment): PickupAppointment => ({
  id: appointment.id,
  startsAt: appointment.startsAt,
  endsAt: appointment.endsAt,
  status: appointment.status,
});

/** Cita para recoger lo apartado: una sola activa por apartado, en la sucursal del apartado. */
@Injectable()
export class ReservationPickupsService {
  constructor(
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(Appointment)
    private readonly appointments: Repository<Appointment>,
    private readonly reservations: ReservationsService,
    private readonly agenda: AppointmentsService,
    private readonly stock: StockService,
    private readonly realtime: RealtimeService,
    private readonly inbox: InboxService,
    private readonly notifications: NotificationsService,
  ) {}

  private whenText(startsAt: Date, timezone: string): string {
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: timezone,
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(startsAt);
  }

  private isOpen(reservation: Reservation, now: Date): boolean {
    return (
      ACTIVE_RESERVATION_STATUSES.includes(reservation.status) &&
      reservation.expiresAt > now
    );
  }

  /** Horarios libres de ese día, desde hoy hasta el día en que vence el apartado. */
  async availability(userId: number, code: string, date: string) {
    const reservation = await this.reservations.findOfCustomer(userId, code);
    const branch = await this.branches.findOneByOrFail({
      id: reservation.branchId,
    });
    const now = new Date();
    const inRange =
      this.isOpen(reservation, now) &&
      date >= localDate(now, branch.timezone) &&
      date <= localDate(reservation.expiresAt, branch.timezone);
    const slots = inRange
      ? (
          await this.agenda.freeSlots(
            reservation.opticaId,
            branch,
            date,
            null,
            PICKUP_MINUTES,
          )
        ).filter((slot) => slot.startsAt < reservation.expiresAt)
      : [];
    return {
      branchId: branch.id,
      timezone: branch.timezone,
      date,
      durationMinutes: PICKUP_MINUTES,
      closed: this.agenda.isClosed(branch, date),
      slots,
    };
  }

  /** Agenda la cita; si el apartado ya tenía una activa, la reagenda en el mismo registro. */
  async schedule(
    userId: number,
    code: string,
    rawStartsAt: string,
  ): Promise<PickupAppointment> {
    const found = await this.reservations.findOfCustomer(userId, code);
    const branch = await this.branches.findOneByOrFail({ id: found.branchId });
    const startsAt = new Date(rawStartsAt);
    const endsAt = new Date(startsAt.getTime() + PICKUP_MINUTES * 60_000);
    if (startsAt.getTime() < Date.now()) {
      throw new BadRequestException({
        message: 'No se puede agendar una cita en el pasado',
        code: 'PAST_DATE',
      });
    }
    const onGrid = this.agenda
      .gridSlots(localDate(startsAt, branch.timezone), PICKUP_MINUTES, branch)
      .some((slot) => slot.getTime() === startsAt.getTime());
    if (!onGrid) {
      throw new BadRequestException({
        message: 'Elige uno de los horarios disponibles.',
        code: 'INVALID_SLOT',
      });
    }

    const saved = await this.stock.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `pickup:${branch.id}`,
      ]);
      const reservation = await manager.findOne(Reservation, {
        where: { id: found.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!reservation || !this.isOpen(reservation, new Date())) {
        throw closed();
      }
      if (startsAt >= reservation.expiresAt) {
        throw new BadRequestException({
          message: 'La cita debe ser antes de que venza tu apartado.',
          code: 'AFTER_EXPIRATION',
        });
      }
      const current = await manager.findOne(Appointment, {
        where: {
          reservationId: reservation.id,
          status: In(ACTIVE_PICKUP_STATUSES),
        },
        order: { id: 'DESC' },
      });
      await this.agenda.assertFree(
        reservation.opticaId,
        branch.id,
        null,
        startsAt,
        endsAt,
        current?.id,
        manager,
      );
      const appointment = await manager.save(
        current
          ? Object.assign(current, { startsAt, endsAt, reminderSentAt: null })
          : manager.create(Appointment, {
              opticaId: reservation.opticaId,
              branchId: branch.id,
              patientId: reservation.patientId,
              customerName: reservation.patientId
                ? null
                : reservation.customerName,
              customerPhone: reservation.patientId
                ? null
                : reservation.customerPhone,
              optometristId: null,
              startsAt,
              endsAt,
              type: 'pickup',
              status: 'scheduled',
              notes: `Recoger apartado ${reservation.code}`,
              reservationId: reservation.id,
              reminderSentAt: null,
              createdByUserId: userId,
            }),
      );
      announceReservation(
        this.realtime,
        manager,
        reservation,
        reservation.status,
      );
      announceAppointment(this.realtime, manager, appointment);
      const when = this.whenText(startsAt, branch.timezone);
      await this.inbox.notifyStaff(
        manager,
        {
          opticaId: reservation.opticaId,
          branchId: branch.id,
          roles: FRONT_DESK,
        },
        {
          type: current ? 'appointment.rescheduled' : 'appointment.scheduled',
          mail: true,
          title: current
            ? `Cita cambiada: ${reservation.code}`
            : `Cita para recoger: ${reservation.code}`,
          body: current
            ? `${reservation.customerName} cambió su cita para recoger ${reservation.code} al ${when}.`
            : `${reservation.customerName} agendó su cita para recoger ${reservation.code} el ${when}.`,
          refType: 'appointment',
          refId: appointment.id,
          data: {
            code: reservation.code,
            branchId: branch.id,
            reservationId: reservation.id,
          },
        },
      );
      return appointment;
    });
    if (found.customerEmail) {
      await this.notifications.email({
        opticaId: found.opticaId,
        to: found.customerEmail,
        name: found.customerName,
        subject: `Tu cita para recoger el apartado ${found.code}`,
        body: `Quedó agendada tu cita para recoger tu apartado ${found.code} en la sucursal ${branch.name}, el ${this.whenText(startsAt, branch.timezone)}.\n\nSi no puedes asistir, cambia o cancela la cita desde tu cuenta.`,
        refType: 'appointment',
        refId: saved.id,
      });
    }
    return toPickup(saved);
  }

  async cancel(userId: number, code: string): Promise<void> {
    const reservation = await this.reservations.findOfCustomer(userId, code);
    const active = await this.appointments.existsBy({
      reservationId: reservation.id,
      status: In(ACTIVE_PICKUP_STATUSES),
    });
    if (!active) {
      throw new NotFoundException('Este apartado no tiene una cita activa');
    }
    await this.stock.transaction(async (manager) => {
      const cancelled = await cancelPickups(manager, [reservation.id]);
      announceReservation(
        this.realtime,
        manager,
        reservation,
        reservation.status,
      );
      for (const appointment of cancelled) {
        announceAppointment(this.realtime, manager, appointment);
      }
      if (!cancelled.length) return;
      await this.inbox.notifyStaff(
        manager,
        {
          opticaId: reservation.opticaId,
          branchId: reservation.branchId,
          roles: FRONT_DESK,
        },
        {
          type: 'appointment.cancelled',
          mail: true,
          title: `Cita cancelada: ${reservation.code}`,
          body: `${reservation.customerName} canceló su cita para recoger ${reservation.code}.`,
          refType: 'appointment',
          refId: cancelled[0].id,
          data: {
            code: reservation.code,
            branchId: reservation.branchId,
            reservationId: reservation.id,
          },
        },
      );
    });
  }
}
