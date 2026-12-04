import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  FindOptionsWhere,
  EntityManager,
  In,
  LessThan,
  MoreThan,
  Not,
  Repository,
} from 'typeorm';
import { Branch } from '../branches/branch.entity';
import { BranchesService } from '../branches/branches.service';
import { rangesOn, scheduleConflict } from '../branches/schedule';
import type { AuthUser } from '../common/auth';
import { canSeeBranch } from '../common/branch-scope';
import { addDays, localDate, localRange } from '../common/dates';
import { normalizePhone } from '../common/mexico';
import { opticaOf } from '../common/optica-staff';
import { InboxService } from '../inbox/inbox.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Optica } from '../opticas/optica.entity';
import { Patient, patientFullName } from '../patients/patient.entity';
import { PatientsService } from '../patients/patients.service';
import { Reservation } from '../portal/reservation.entity';
import { announceAppointment, announceReservation } from '../realtime/announce';
import { RealtimeService } from '../realtime/realtime.service';
import { User, UserRole } from '../users/user.entity';
import { Appointment, AppointmentStatus } from './appointment.entity';
import {
  AppointmentStatusDto,
  AvailabilityQueryDto,
  CreateAppointmentDto,
  ListAppointmentsQueryDto,
  UpdateAppointmentDto,
} from './dto/appointment.dto';
import { formatLocalDay, formatLocalTime, zonedInstant } from './zoned-time';

const MINUTE = 60_000;
const DEFAULT_DURATION = 30;
const MAX_RANGE_DAYS = 62;
const DAY_START_MINUTES = 9 * 60;
const DAY_END_MINUTES = 19 * 60;
const SLOT_STEP_MINUTES = 30;
const REMINDER_WINDOW_MS = 24 * 60 * MINUTE;
const REMINDER_INTERVAL_MS = 30 * MINUTE;
const REMINDER_BATCH = 200;
const EDITABLE: AppointmentStatus[] = ['scheduled', 'confirmed'];
const FINAL: AppointmentStatus[] = ['done', 'cancelled'];

type AppointmentWithPatient = Appointment & { patient?: Patient | null };

@Injectable()
export class AppointmentsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AppointmentsService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(Appointment)
    private readonly appointments: Repository<Appointment>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    @InjectRepository(Branch) private readonly branchRepo: Repository<Branch>,
    @InjectRepository(Reservation)
    private readonly reservations: Repository<Reservation>,
    private readonly branches: BranchesService,
    private readonly patients: PatientsService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
    private readonly realtime: RealtimeService,
    private readonly inbox: InboxService,
  ) {}

  onModuleInit(): void {
    if (this.config.get<string>('NODE_ENV') === 'test') return;
    this.timer = setInterval(() => {
      this.sendDueReminders().catch((error: unknown) =>
        this.logger.error(`Recordatorios de citas: ${String(error)}`),
      );
    }, REMINDER_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async list(user: AuthUser, query: ListAppointmentsQueryDto) {
    const opticaId = opticaOf(user);
    const branch = await this.branches.resolve(user, query.branchId);
    const today = localDate(new Date(), branch.timezone);
    const from = query.from ?? today;
    const to = query.to ?? from;
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
    if (days < 1) {
      throw new BadRequestException('"to" no puede ser anterior a "from"');
    }
    if (days > MAX_RANGE_DAYS) {
      throw new BadRequestException(
        `El rango no puede pasar de ${MAX_RANGE_DAYS} días`,
      );
    }
    const { start, end } = localRange(from, to, branch.timezone);
    const items = await this.appointments.find({
      where: {
        opticaId,
        branchId: branch.id,
        startsAt: Between(start, new Date(end.getTime() - 1)),
        ...(query.optometristId ? { optometristId: query.optometristId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      relations: { patient: true },
      order: { startsAt: 'ASC', id: 'ASC' },
    });
    return {
      branchId: branch.id,
      timezone: branch.timezone,
      from,
      to,
      items: await this.views(items),
    };
  }

  async create(user: AuthUser, dto: CreateAppointmentDto) {
    const opticaId = opticaOf(user);
    const branch = await this.branches.resolve(user, dto.branchId);
    const startsAt = this.futureDate(dto.startsAt);
    const endsAt = new Date(
      startsAt.getTime() + (dto.durationMinutes ?? DEFAULT_DURATION) * MINUTE,
    );
    const optometristId = await this.validOptometrist(user, dto.optometristId);
    let patientId: number | null = null;
    let customerName: string | null = null;
    let customerPhone: string | null = null;
    if (dto.patientId) {
      patientId = (await this.patients.findOwned(user, dto.patientId)).id;
    } else {
      customerName = (dto.customerName ?? '').trim();
      customerPhone = normalizePhone(dto.customerPhone);
      if (!customerName) {
        throw new BadRequestException('Falta el nombre de quien va a la cita');
      }
      if (!customerPhone) {
        throw new BadRequestException('El teléfono debe tener 10 dígitos');
      }
    }
    if (dto.reservationId) {
      const reservation = await this.reservations.findOneBy({
        id: dto.reservationId,
        opticaId,
      });
      if (!reservation || !canSeeBranch(user, reservation.branchId)) {
        throw new NotFoundException('Apartado no encontrado');
      }
    }
    this.assertOpen(branch, startsAt, endsAt);
    if (!dto.force) {
      await this.assertFree(
        opticaId,
        branch.id,
        optometristId,
        startsAt,
        endsAt,
      );
    }
    const saved = await this.appointments.save(
      this.appointments.create({
        opticaId,
        branchId: branch.id,
        patientId,
        customerName,
        customerPhone,
        optometristId,
        startsAt,
        endsAt,
        type: dto.type ?? 'exam',
        status: 'scheduled',
        notes: dto.notes?.trim() || null,
        reservationId: dto.reservationId ?? null,
        reminderSentAt: null,
        createdByUserId: user.id,
      }),
    );
    await this.announce(saved);
    await this.emailPatient(saved.id, 'scheduled');
    return this.viewOf(opticaId, saved.id);
  }

  async update(user: AuthUser, id: number, dto: UpdateAppointmentDto) {
    const opticaId = opticaOf(user);
    const appointment = await this.findOwned(user, id);
    if (!EDITABLE.includes(appointment.status)) {
      throw new ConflictException({
        message: 'Esta cita ya no se puede modificar',
        code: 'NOT_EDITABLE',
      });
    }
    const currentMinutes =
      (appointment.endsAt.getTime() - appointment.startsAt.getTime()) / MINUTE;
    let startsAt = appointment.startsAt;
    let optometristId = appointment.optometristId;
    let scheduleChanged = false;
    if (dto.startsAt !== undefined) {
      startsAt = this.futureDate(dto.startsAt);
      scheduleChanged = true;
    }
    if (dto.durationMinutes !== undefined) scheduleChanged = true;
    if (dto.optometristId !== undefined) {
      optometristId = await this.validOptometrist(user, dto.optometristId);
      scheduleChanged = true;
    }
    const endsAt = new Date(
      startsAt.getTime() + (dto.durationMinutes ?? currentMinutes) * MINUTE,
    );
    if (dto.startsAt !== undefined || dto.durationMinutes !== undefined) {
      this.assertOpen(
        await this.branchRepo.findOneByOrFail({ id: appointment.branchId }),
        startsAt,
        endsAt,
      );
    }
    if (scheduleChanged && !dto.force) {
      await this.assertFree(
        opticaId,
        appointment.branchId,
        optometristId,
        startsAt,
        endsAt,
        appointment.id,
      );
    }
    if (dto.startsAt !== undefined) appointment.reminderSentAt = null;
    appointment.startsAt = startsAt;
    appointment.endsAt = endsAt;
    appointment.optometristId = optometristId;
    if (dto.type !== undefined) appointment.type = dto.type;
    if (dto.notes !== undefined) appointment.notes = dto.notes?.trim() || null;
    await this.appointments.save(appointment);
    await this.announce(appointment);
    if (dto.startsAt !== undefined) await this.emailPatient(id, 'rescheduled');
    return this.viewOf(opticaId, id);
  }

  async setStatus(user: AuthUser, id: number, dto: AppointmentStatusDto) {
    const opticaId = opticaOf(user);
    const appointment = await this.findOwned(user, id);
    if (
      FINAL.includes(appointment.status) &&
      appointment.status !== dto.status
    ) {
      throw new ConflictException({
        message: 'Esta cita ya está cerrada y no cambia de estado',
        code: 'INVALID_STATUS',
      });
    }
    const cancelling =
      dto.status === 'cancelled' && appointment.status !== 'cancelled';
    appointment.status = dto.status;
    await this.appointments.save(appointment);
    await this.announce(appointment);
    if (cancelling) await this.emailPatient(id, 'cancelled');
    return this.viewOf(opticaId, id);
  }

  async availability(user: AuthUser, query: AvailabilityQueryDto) {
    const opticaId = opticaOf(user);
    const branch = await this.branches.resolve(user, query.branchId);
    const optometristId = await this.validOptometrist(
      user,
      query.optometristId,
    );
    const duration = query.durationMinutes ?? DEFAULT_DURATION;
    return {
      branchId: branch.id,
      timezone: branch.timezone,
      date: query.date,
      durationMinutes: duration,
      closed: this.isClosed(branch, query.date),
      slots: await this.freeSlots(
        opticaId,
        branch,
        query.date,
        optometristId,
        duration,
      ),
    };
  }

  /** La sucursal tiene horario y ese día no atiende. */
  isClosed(branch: Branch, day: string): boolean {
    return !!branch.schedule && rangesOn(branch.schedule, day).length === 0;
  }

  /** El horario de la sucursal no se salta ni forzando la cita. */
  private assertOpen(branch: Branch, startsAt: Date, endsAt: Date): void {
    const conflict = scheduleConflict(
      branch.schedule,
      startsAt,
      endsAt,
      branch.timezone,
    );
    if (conflict === 'closed') {
      throw new BadRequestException({
        message: 'La sucursal no atiende ese día',
        code: 'CLOSED_DAY',
      });
    }
    if (conflict === 'outside') {
      throw new BadRequestException({
        message: 'Esa hora queda fuera del horario de la sucursal',
        code: 'OUTSIDE_HOURS',
      });
    }
  }

  /**
   * Horarios de la rejilla del día, libres o no: cada 30 min dentro del horario de la sucursal
   * o, si no tiene, de 9:00 a 19:00.
   */
  gridSlots(day: string, duration: number, branch: Branch): Date[] {
    const ranges = branch.schedule
      ? rangesOn(branch.schedule, day)
      : [[DAY_START_MINUTES, DAY_END_MINUTES]];
    const slots: Date[] = [];
    for (const [open, close] of ranges) {
      for (
        let minutes = open;
        minutes + duration <= close;
        minutes += SLOT_STEP_MINUTES
      ) {
        slots.push(zonedInstant(day, minutes, branch.timezone));
      }
    }
    return slots;
  }

  /** Los horarios libres de la sucursal ese día, ya sin los pasados. */
  async freeSlots(
    opticaId: number,
    branch: Branch,
    day: string,
    optometristId: number | null,
    duration = DEFAULT_DURATION,
  ): Promise<{ startsAt: Date; time: string }[]> {
    const dayStart = zonedInstant(day, 0, branch.timezone);
    const dayEnd = zonedInstant(addDays(day, 1), 0, branch.timezone);
    const busy = await this.appointments.find({
      where: {
        opticaId,
        status: Not('cancelled'),
        startsAt: LessThan(dayEnd),
        endsAt: MoreThan(dayStart),
        ...(optometristId ? { optometristId } : { branchId: branch.id }),
      },
    });
    const now = Date.now();
    return this.gridSlots(day, duration, branch)
      .filter((startsAt) => startsAt.getTime() > now)
      .filter((startsAt) => {
        const endsAt = new Date(startsAt.getTime() + duration * MINUTE);
        return !busy.some((other) =>
          this.collides(other, optometristId, startsAt, endsAt),
        );
      })
      .map((startsAt) => ({
        startsAt,
        time: formatLocalTime(startsAt, branch.timezone),
      }));
  }

  async remind(user: AuthUser, id: number) {
    const opticaId = opticaOf(user);
    const appointment = await this.appointments.findOne({
      where: { id, opticaId },
      relations: { patient: true },
    });
    if (!appointment || !canSeeBranch(user, appointment.branchId)) {
      throw new NotFoundException('Cita no encontrada');
    }
    if (!EDITABLE.includes(appointment.status)) {
      throw new ConflictException({
        message: 'Solo se recuerdan las citas agendadas o confirmadas',
        code: 'NOT_REMINDABLE',
      });
    }
    const [branch, optica] = await Promise.all([
      this.branchRepo.findOneByOrFail({ id: appointment.branchId }),
      this.opticas.findOneByOrFail({ id: opticaId }),
    ]);
    const phone = this.phoneOf(appointment);
    const email = appointment.patient?.email ?? null;
    if (!phone && !email) {
      throw new BadRequestException({
        message: 'La cita no tiene un correo ni un teléfono al que avisar',
        code: 'NO_CONTACT',
      });
    }
    const body = this.reminderText(appointment, branch, optica);
    const message = email
      ? await this.sendReminder(appointment, branch, optica)
      : null;
    const reminderSentAt = message ? new Date() : null;
    if (reminderSentAt) {
      await this.appointments.update({ id }, { reminderSentAt });
    }
    await this.remindCustomersInApp([appointment]);
    return {
      sent: !!message,
      reminderSentAt,
      body,
      whatsappLink: phone
        ? NotificationsService.whatsappLink(phone, body)
        : null,
    };
  }

  /** Avisa de las citas que empiezan en las próximas 24 h. Devuelve cuántos avisos salieron. */
  async sendDueReminders(now = new Date()): Promise<number> {
    const until = new Date(now.getTime() + REMINDER_WINDOW_MS);
    const claimed: unknown = await this.appointments.query(
      `UPDATE appointments SET "reminderSentAt" = $1
       WHERE id IN (
         SELECT a.id FROM appointments a
         WHERE a.status IN ('scheduled', 'confirmed')
           AND a."reminderSentAt" IS NULL
           AND a."startsAt" > $1 AND a."startsAt" <= $2
           AND EXISTS (
             SELECT 1 FROM patients p WHERE p.id = a."patientId" AND p.email IS NOT NULL)
         ORDER BY a."startsAt"
         LIMIT $3
         FOR UPDATE OF a SKIP LOCKED)
       RETURNING id`,
      [now, until, REMINDER_BATCH],
    );
    const rows = (
      Array.isArray(claimed) && Array.isArray(claimed[0]) ? claimed[0] : claimed
    ) as { id: number }[];
    if (!rows.length) return 0;

    const due = await this.appointments.find({
      where: { id: In(rows.map((row) => row.id)) },
      relations: { patient: true },
    });
    const branches = new Map(
      (
        await this.branchRepo.findBy({
          id: In([...new Set(due.map((item) => item.branchId))]),
        })
      ).map((branch) => [branch.id, branch]),
    );
    const opticas = new Map(
      (
        await this.opticas.findBy({
          id: In([...new Set(due.map((item) => item.opticaId))]),
        })
      ).map((optica) => [optica.id, optica]),
    );
    let sent = 0;
    const unsent: number[] = [];
    for (const appointment of due) {
      const branch = branches.get(appointment.branchId);
      const optica = opticas.get(appointment.opticaId);
      const message =
        branch && optica
          ? await this.sendReminder(appointment, branch, optica)
          : null;
      if (message) sent += 1;
      else unsent.push(appointment.id);
    }
    if (unsent.length) {
      await this.appointments.update(
        { id: In(unsent) },
        { reminderSentAt: null },
      );
    }
    await this.remindCustomersInApp(due);
    return sent;
  }

  /** La campanita de quien apartó avisa de la cita para recoger, además del correo. */
  private async remindCustomersInApp(
    appointments: Appointment[],
  ): Promise<void> {
    const linked = appointments.filter((item) => item.reservationId);
    if (!linked.length) return;
    const [reservations, branches] = await Promise.all([
      this.reservations.findBy({
        id: In(linked.map((item) => item.reservationId as number)),
      }),
      this.branchRepo.findBy({
        id: In([...new Set(linked.map((item) => item.branchId))]),
      }),
    ]);
    for (const appointment of linked) {
      const reservation = reservations.find(
        (item) => item.id === appointment.reservationId,
      );
      const branch = branches.find((item) => item.id === appointment.branchId);
      if (!reservation?.customerUserId || !branch) continue;
      const day = formatLocalDay(appointment.startsAt, branch.timezone);
      const time = formatLocalTime(appointment.startsAt, branch.timezone);
      await this.appointments.manager.transaction((manager) =>
        this.inbox.notify(manager, {
          userIds: [reservation.customerUserId as number],
          opticaId: reservation.opticaId,
          type: 'appointment.reminder',
          title: 'Recordatorio de tu cita',
          body: `Te esperamos en ${branch.name} el ${day} a las ${time} para recoger tu apartado ${reservation.code}.`,
          refType: 'reservation',
          refId: reservation.id,
          data: { code: reservation.code, appointmentId: appointment.id },
        }),
      );
    }
  }

  private async announce(appointment: Appointment): Promise<void> {
    announceAppointment(this.realtime, undefined, appointment);
    if (!appointment.reservationId) return;
    const reservation = await this.reservations.findOneBy({
      id: appointment.reservationId,
    });
    if (reservation) {
      announceReservation(
        this.realtime,
        undefined,
        reservation,
        reservation.status,
      );
    }
  }

  private async findOwned(user: AuthUser, id: number): Promise<Appointment> {
    const appointment = await this.appointments.findOneBy({
      id,
      opticaId: opticaOf(user),
    });
    if (!appointment || !canSeeBranch(user, appointment.branchId)) {
      throw new NotFoundException('Cita no encontrada');
    }
    return appointment;
  }

  private async viewOf(opticaId: number, id: number) {
    const appointment = await this.appointments.findOneOrFail({
      where: { id, opticaId },
      relations: { patient: true },
    });
    return (await this.views([appointment]))[0];
  }

  private async views(appointments: AppointmentWithPatient[]) {
    const ids = [
      ...new Set(
        appointments.flatMap((item) =>
          item.optometristId ? [item.optometristId] : [],
        ),
      ),
    ];
    const staff = ids.length ? await this.users.findBy({ id: In(ids) }) : [];
    const names = new Map(staff.map((member) => [member.id, member.name]));
    return appointments.map((item) => ({
      id: item.id,
      branchId: item.branchId,
      patient: item.patient
        ? {
            id: item.patient.id,
            fullName: patientFullName(item.patient),
            phone: item.patient.phone,
          }
        : null,
      customerName: item.customerName,
      customerPhone: item.customerPhone,
      optometrist: item.optometristId
        ? {
            id: item.optometristId,
            name: names.get(item.optometristId) ?? null,
          }
        : null,
      startsAt: item.startsAt,
      endsAt: item.endsAt,
      type: item.type,
      status: item.status,
      notes: item.notes,
      reservationId: item.reservationId,
      reminderSentAt: item.reminderSentAt,
      createdAt: item.createdAt,
    }));
  }

  private futureDate(raw: string): Date {
    const date = new Date(raw);
    if (date.getTime() < Date.now()) {
      throw new BadRequestException({
        message: 'No se puede agendar una cita en el pasado',
        code: 'PAST_DATE',
      });
    }
    return date;
  }

  private async validOptometrist(
    user: AuthUser,
    id: number | null | undefined,
  ): Promise<number | null> {
    if (!id) return null;
    const base = { id, opticaId: opticaOf(user), active: true };
    const member = await this.users.findOne({
      where: user.branchId
        ? [
            { ...base, role: UserRole.Optometrist, branchId: user.branchId },
            { ...base, role: UserRole.Owner },
          ]
        : { ...base, role: In([UserRole.Optometrist, UserRole.Owner]) },
    });
    if (!member) {
      throw new BadRequestException(
        'Ese optometrista no existe o no está activo en tu óptica',
      );
    }
    return member.id;
  }

  /** Con optometrista choca si se traslapa con otra suya; sin él, si la sucursal ya tiene una a esa hora. */
  private collides(
    other: Appointment,
    optometristId: number | null,
    startsAt: Date,
    endsAt: Date,
  ): boolean {
    if (optometristId) {
      return (
        other.optometristId === optometristId &&
        other.startsAt < endsAt &&
        other.endsAt > startsAt
      );
    }
    return other.startsAt.getTime() === startsAt.getTime();
  }

  async assertFree(
    opticaId: number,
    branchId: number,
    optometristId: number | null,
    startsAt: Date,
    endsAt: Date,
    exceptId?: number,
    manager?: EntityManager,
  ): Promise<void> {
    const base: FindOptionsWhere<Appointment> = {
      opticaId,
      status: Not('cancelled'),
      ...(exceptId ? { id: Not(exceptId) } : {}),
    };
    const repository = manager
      ? manager.getRepository(Appointment)
      : this.appointments;
    const conflict = await repository.findOne({
      where: optometristId
        ? {
            ...base,
            optometristId,
            startsAt: LessThan(endsAt),
            endsAt: MoreThan(startsAt),
          }
        : { ...base, branchId, startsAt },
    });
    if (conflict) {
      throw new ConflictException({
        message: optometristId
          ? 'El optometrista ya tiene una cita en ese horario'
          : 'La sucursal ya tiene una cita a esa hora',
        code: 'SLOT_TAKEN',
        appointmentId: conflict.id,
      });
    }
  }

  private phoneOf(appointment: AppointmentWithPatient): string | null {
    return appointment.patient?.phone ?? appointment.customerPhone;
  }

  private reminderText(
    appointment: AppointmentWithPatient,
    branch: Branch,
    optica: Optica,
  ): string {
    const name = (
      appointment.patient?.firstName ??
      appointment.customerName ??
      ''
    )
      .trim()
      .split(/\s+/)[0];
    const day = formatLocalDay(appointment.startsAt, branch.timezone);
    const time = formatLocalTime(appointment.startsAt, branch.timezone);
    return `Hola${name ? ` ${name}` : ''}, te recordamos tu cita en ${optica.name} (sucursal ${branch.name}) el ${day} a las ${time}. Si no puedes asistir, avísanos por este medio.`;
  }

  private sendReminder(
    appointment: AppointmentWithPatient,
    branch: Branch,
    optica: Optica,
  ) {
    const patient = appointment.patient;
    if (!patient?.email) return null;
    const day = formatLocalDay(appointment.startsAt, branch.timezone);
    const time = formatLocalTime(appointment.startsAt, branch.timezone);
    return this.notifications.email({
      opticaId: appointment.opticaId,
      to: patient.email,
      name: patientFullName(patient),
      subject: `Recordatorio de tu cita en ${optica.name}`,
      body: `Te recordamos tu cita en ${optica.name}, sucursal ${branch.name}, el ${day} a las ${time}.\n\nSi no puedes asistir, avisa a la óptica con anticipación.`,
      refType: 'appointment',
      refId: appointment.id,
    });
  }

  /** Solo llega a pacientes con correo; quien agenda sin expediente no tiene a dónde recibirlo. */
  private async emailPatient(
    id: number,
    change: 'scheduled' | 'rescheduled' | 'cancelled',
  ): Promise<void> {
    const appointment = await this.appointments.findOne({
      where: { id },
      relations: { patient: true },
    });
    const patient = appointment?.patient;
    if (!appointment || !patient?.email) return;
    const [branch, optica] = await Promise.all([
      this.branchRepo.findOneBy({ id: appointment.branchId }),
      this.opticas.findOneBy({ id: appointment.opticaId }),
    ]);
    if (!branch || !optica) return;
    const day = formatLocalDay(appointment.startsAt, branch.timezone);
    const time = formatLocalTime(appointment.startsAt, branch.timezone);
    const where = `${optica.name}, sucursal ${branch.name}`;
    const texts = {
      scheduled: {
        subject: `Tu cita en ${optica.name}`,
        body: `Quedó agendada tu cita en ${where}, el ${day} a las ${time}.\n\nSi no puedes asistir, avisa a la óptica con anticipación.`,
      },
      rescheduled: {
        subject: `Tu cita en ${optica.name} cambió de horario`,
        body: `Tu cita en ${where} cambió. El nuevo horario es el ${day} a las ${time}.\n\nSi no puedes asistir, avisa a la óptica con anticipación.`,
      },
      cancelled: {
        subject: `Tu cita en ${optica.name} fue cancelada`,
        body: `Se canceló tu cita en ${where}, del ${day} a las ${time}. Para agendar otra, comunícate con la óptica.`,
      },
    };
    await this.notifications.email({
      opticaId: appointment.opticaId,
      to: patient.email,
      name: patientFullName(patient),
      ...texts[change],
      refType: 'appointment',
      refId: appointment.id,
    });
  }
}
