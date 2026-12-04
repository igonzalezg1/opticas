import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { Appointment } from '../appointments/appointment.entity';
import { BranchesService } from '../branches/branches.service';
import type { AuthUser } from '../common/auth';
import { branchFilter, canSeeBranch } from '../common/branch-scope';
import { money } from '../common/columns';
import { localDate } from '../common/dates';
import { normalizePhone } from '../common/mexico';
import { Page, toPage, pageOf } from '../common/pagination';
import { opticaOf } from '../common/optica-staff';
import { FollowUp } from '../crm/follow-up.entity';
import { Exam } from '../exams/exam.entity';
import { describePrescription } from '../exams/prescription-format';
import { LabOrder } from '../lab/lab-order.entity';
import { Reservation } from '../portal/reservation.entity';
import { Sale } from '../sales/sale.entity';
import {
  CreatePatientDto,
  ListPatientsQueryDto,
  UpdatePatientDto,
} from './dto/patient.dto';
import { PatientConsent } from './patient-consent.entity';
import { Patient } from './patient.entity';
import {
  ageOn,
  blank,
  escapeLike,
  normalizeSearch,
  PatientView,
  searchableSql,
  toPatientView,
} from './patient-utils';
import {
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_TYPE_LABELS,
  LAB_STATUS_LABELS,
  RESERVATION_STATUS_LABELS,
  SALE_STATUS_LABELS,
} from './timeline-labels';

export interface TimelineItem {
  type: 'exam' | 'sale' | 'lab_order' | 'reservation' | 'appointment';
  id: number;
  at: Date;
  title: string;
  detail: string;
}

const TIMELINE_SOURCE_LIMIT = 100;
const TIMELINE_LIMIT = 200;

const pesos = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
});

@Injectable()
export class PatientsService {
  constructor(
    @InjectRepository(Patient) private readonly patients: Repository<Patient>,
    @InjectRepository(Exam) private readonly exams: Repository<Exam>,
    @InjectRepository(Sale) private readonly sales: Repository<Sale>,
    @InjectRepository(LabOrder)
    private readonly labOrders: Repository<LabOrder>,
    @InjectRepository(Reservation)
    private readonly reservations: Repository<Reservation>,
    @InjectRepository(Appointment)
    private readonly appointments: Repository<Appointment>,
    @InjectRepository(FollowUp)
    private readonly followUps: Repository<FollowUp>,
    @InjectRepository(PatientConsent)
    private readonly consents: Repository<PatientConsent>,
    private readonly branches: BranchesService,
  ) {}

  /** El paciente de la óptica de quien pregunta; quien trabaja en una sucursal solo abre los suyos. */
  async findOwned(user: AuthUser, id: number): Promise<Patient> {
    const patient = await this.patients.findOneBy({
      id,
      opticaId: opticaOf(user),
      active: true,
    });
    if (!patient || !canSeeBranch(user, patient.branchId)) {
      throw new NotFoundException('Paciente no encontrado');
    }
    return patient;
  }

  async list(
    user: AuthUser,
    query: ListPatientsQueryDto,
  ): Promise<Page<PatientView>> {
    const today = await this.todayOf(user);
    const { skip, limit } = pageOf(query);
    const builder = this.patients
      .createQueryBuilder('patient')
      .where('patient.opticaId = :opticaId', { opticaId: opticaOf(user) })
      .andWhere('patient.active = true');
    if (user.branchId) {
      builder.andWhere('patient.branchId = :branchId', {
        branchId: user.branchId,
      });
    }
    if (query.prospects !== undefined) {
      builder.andWhere('patient.isProspect = :prospects', {
        prospects: query.prospects,
      });
    }
    const text = normalizeSearch(query.q?.trim() ?? '');
    if (text) {
      const digits = text.replace(/\D/g, '');
      const looksLikePhone = digits.length >= 3 && /^[\d\s()+-]+$/.test(text);
      builder
        .andWhere(
          new Brackets((where) => {
            where
              .where(
                `${searchableSql(`patient."firstName" || ' ' || patient."lastName"`)} LIKE :like`,
              )
              .orWhere(
                `${searchableSql(`coalesce(patient.email, '')`)} LIKE :like`,
              );
            if (looksLikePhone) {
              where.orWhere('patient.phone LIKE :phoneLike', {
                phoneLike: `%${digits}%`,
              });
            }
          }),
        )
        .setParameter('like', `%${escapeLike(text)}%`);
    }
    const [items, total] = await builder
      .orderBy('patient.firstName', 'ASC')
      .addOrderBy('patient.lastName', 'ASC')
      .addOrderBy('patient.id', 'ASC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    return toPage(
      items.map((patient) => toPatientView(patient, today)),
      total,
      query,
    );
  }

  async create(user: AuthUser, dto: CreatePatientDto): Promise<PatientView> {
    const opticaId = opticaOf(user);
    const branch = await this.branches.resolve(user, dto.branchId);
    const today = localDate(new Date(), branch.timezone);
    const phone = this.cleanPhone(dto.phone);
    if (phone && !dto.allowDuplicate) {
      await this.assertPhoneFree(user, phone);
    }
    const patient = this.patients.create({
      opticaId,
      branchId: branch.id,
      firstName: dto.firstName.trim(),
      lastName: '',
      source: dto.source ?? 'walk_in',
      isProspect: false,
      history: {},
      fiscal: null,
      phone,
      privacyAcceptedAt: null,
      privacySignedAt: null,
    });
    this.applyChanges(patient, dto, today);
    return toPatientView(await this.saveWithConsent(user, patient, dto), today);
  }

  async update(
    user: AuthUser,
    id: number,
    dto: UpdatePatientDto,
  ): Promise<PatientView> {
    const patient = await this.findOwned(user, id);
    const today = await this.todayOf(user);
    if (dto.firstName !== undefined) patient.firstName = dto.firstName.trim();
    if (dto.phone !== undefined) {
      const phone = this.cleanPhone(dto.phone);
      if (phone && phone !== patient.phone && !dto.allowDuplicate) {
        await this.assertPhoneFree(user, phone, id);
      }
      patient.phone = phone;
    }
    this.applyChanges(patient, dto, today);
    return toPatientView(await this.saveWithConsent(user, patient, dto), today);
  }

  /** La firma más reciente del aviso de privacidad, o `null` si no ha firmado en el sistema. */
  async consent(user: AuthUser, id: number) {
    const patient = await this.findOwned(user, id);
    const consent = await this.consents.findOne({
      where: { patientId: patient.id },
      order: { signedAt: 'DESC', id: 'DESC' },
    });
    if (!consent) return null;
    return {
      id: consent.id,
      text: consent.text,
      signature: consent.signature,
      signatureWidth: consent.signatureWidth,
      signatureHeight: consent.signatureHeight,
      signedBy: consent.signedBy,
      signedAt: consent.signedAt,
    };
  }

  private saveWithConsent(
    user: AuthUser,
    patient: Patient,
    dto: CreatePatientDto | UpdatePatientDto,
  ): Promise<Patient> {
    const { consent } = dto;
    if (!consent) return this.patients.save(patient);
    return this.patients.manager.transaction(async (manager) => {
      const now = new Date();
      patient.privacyAcceptedAt ??= now;
      patient.privacySignedAt = now;
      const saved = await manager.save(patient);
      await manager.save(
        manager.create(PatientConsent, {
          opticaId: saved.opticaId,
          patientId: saved.id,
          text: consent.text.trim(),
          signature: consent.signature.trim(),
          signatureWidth: consent.signatureWidth,
          signatureHeight: consent.signatureHeight,
          signedBy: blank(consent.signedBy),
          collectedById: user.id,
          signedAt: now,
        }),
      );
      return saved;
    });
  }

  async detail(user: AuthUser, id: number) {
    const opticaId = opticaOf(user);
    const patient = await this.findOwned(user, id);
    const today = await this.todayOf(user);
    const scope = branchFilter(user);
    const balanceQuery = this.sales
      .createQueryBuilder('sale')
      .select('COALESCE(SUM(sale.total - sale.paid), 0)', 'balance')
      .where('sale.opticaId = :opticaId AND sale.patientId = :id', {
        opticaId,
        id,
      })
      .andWhere(`sale.status = 'open'`);
    if (user.branchId) {
      balanceQuery.andWhere('sale.branchId = :branchId', {
        branchId: user.branchId,
      });
    }
    const [
      lastExam,
      balance,
      salesCount,
      pendingFollowUps,
      activeReservations,
      nextAppointment,
    ] = await Promise.all([
      this.exams.findOne({
        where: { opticaId, patientId: id, ...scope },
        order: { examinedAt: 'DESC', id: 'DESC' },
      }),
      balanceQuery.getRawOne<{ balance: string }>(),
      this.sales.countBy({
        opticaId,
        patientId: id,
        status: In(['open', 'paid']),
        ...scope,
      }),
      this.followUps.countBy({
        opticaId,
        patientId: id,
        status: 'pending',
        ...scope,
      }),
      this.reservations.countBy({
        opticaId,
        patientId: id,
        status: In(['pending', 'confirmed']),
        ...scope,
      }),
      this.appointments.findOne({
        where: {
          opticaId,
          ...scope,
          patientId: id,
          status: In(['scheduled', 'confirmed']),
          startsAt: MoreThanOrEqual(new Date()),
        },
        order: { startsAt: 'ASC' },
      }),
    ]);
    return {
      ...toPatientView(patient, today),
      summary: {
        age: ageOn(patient.birthDate, today),
        lastExam: lastExam && {
          id: lastExam.id,
          examinedAt: lastExam.examinedAt,
          prescription: lastExam.prescription,
        },
        pendingBalance: money(Number(balance?.balance ?? 0)),
        salesCount,
        pendingFollowUps,
        activeReservations,
        nextAppointment: nextAppointment && {
          id: nextAppointment.id,
          branchId: nextAppointment.branchId,
          startsAt: nextAppointment.startsAt,
          type: nextAppointment.type,
          status: nextAppointment.status,
        },
      },
    };
  }

  async timeline(user: AuthUser, id: number): Promise<TimelineItem[]> {
    const opticaId = opticaOf(user);
    await this.findOwned(user, id);
    const where = { opticaId, patientId: id, ...branchFilter(user) };
    const take = TIMELINE_SOURCE_LIMIT;
    const [exams, sales, labOrders, reservations, appointments] =
      await Promise.all([
        this.exams.find({ where, order: { examinedAt: 'DESC' }, take }),
        this.sales.find({ where, order: { createdAt: 'DESC' }, take }),
        this.labOrders.find({ where, order: { createdAt: 'DESC' }, take }),
        this.reservations.find({
          where,
          relations: { product: true },
          order: { createdAt: 'DESC' },
          take,
        }),
        this.appointments.find({
          where: { ...where, status: Not('cancelled') },
          order: { startsAt: 'DESC' },
          take,
        }),
      ]);
    const items: TimelineItem[] = [
      ...exams.map((exam) => ({
        type: 'exam' as const,
        id: exam.id,
        at: exam.examinedAt,
        title: 'Examen de la vista',
        detail: [exam.reason, describePrescription(exam.prescription)]
          .filter(Boolean)
          .join(' · '),
      })),
      ...sales.map((sale) => ({
        type: 'sale' as const,
        id: sale.id,
        at: sale.createdAt,
        title: `${sale.status === 'quote' ? 'Cotización' : 'Venta'} ${sale.folio}`,
        detail: `Total ${pesos.format(sale.total)} · ${SALE_STATUS_LABELS[sale.status]}`,
      })),
      ...labOrders.map((order) => ({
        type: 'lab_order' as const,
        id: order.id,
        at: order.createdAt,
        title: `Orden de laboratorio ${order.folio}`,
        detail: LAB_STATUS_LABELS[order.status],
      })),
      ...reservations.map((reservation) => ({
        type: 'reservation' as const,
        id: reservation.id,
        at: reservation.createdAt,
        title: `Apartado ${reservation.code}`,
        detail: `${reservation.product?.name ?? 'Producto'} · ${RESERVATION_STATUS_LABELS[reservation.status]}`,
      })),
      ...appointments.map((appointment) => ({
        type: 'appointment' as const,
        id: appointment.id,
        at: appointment.startsAt,
        title: `Cita: ${APPOINTMENT_TYPE_LABELS[appointment.type]}`,
        detail: APPOINTMENT_STATUS_LABELS[appointment.status],
      })),
    ];
    return items
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, TIMELINE_LIMIT);
  }

  async remove(user: AuthUser, id: number): Promise<void> {
    const opticaId = opticaOf(user);
    const patient = await this.findOwned(user, id);
    patient.active = false;
    await this.patients.save(patient);
    await this.followUps.update(
      { opticaId, patientId: id, status: 'pending' },
      { status: 'dismissed', result: 'Paciente dado de baja' },
    );
  }

  private async todayOf(user: AuthUser): Promise<string> {
    const branch = await this.branches.resolve(user);
    return localDate(new Date(), branch.timezone);
  }

  private cleanPhone(raw: string | undefined | null): string | null {
    if (!raw?.trim()) return null;
    const phone = normalizePhone(raw);
    if (!phone) {
      throw new BadRequestException('El teléfono debe tener 10 dígitos');
    }
    return phone;
  }

  /** Quien trabaja en una sucursal solo choca con los pacientes de la suya. */
  private async assertPhoneFree(
    user: AuthUser,
    phone: string,
    exceptId?: number,
  ): Promise<void> {
    const existing = await this.patients.findOne({
      where: {
        opticaId: opticaOf(user),
        ...branchFilter(user),
        phone,
        active: true,
        ...(exceptId ? { id: Not(exceptId) } : {}),
      },
      order: { id: 'ASC' },
    });
    if (existing) {
      throw new ConflictException({
        message: 'Ya hay un paciente con ese teléfono',
        code: 'PHONE_TAKEN',
        patientId: existing.id,
      });
    }
  }

  private applyChanges(
    patient: Patient,
    dto: CreatePatientDto | UpdatePatientDto,
    today: string,
  ): void {
    if (dto.birthDate && dto.birthDate > today) {
      throw new BadRequestException(
        'La fecha de nacimiento no puede ser futura',
      );
    }
    if (dto.lastName !== undefined) patient.lastName = dto.lastName.trim();
    if (dto.email !== undefined)
      patient.email = blank(dto.email)?.toLowerCase() ?? null;
    if (dto.occupation !== undefined)
      patient.occupation = blank(dto.occupation);
    if (dto.street !== undefined) patient.street = blank(dto.street);
    if (dto.neighborhood !== undefined)
      patient.neighborhood = blank(dto.neighborhood);
    if (dto.city !== undefined) patient.city = blank(dto.city);
    if (dto.notes !== undefined) patient.notes = blank(dto.notes);
    if (dto.birthDate !== undefined) patient.birthDate = dto.birthDate ?? null;
    if (dto.gender !== undefined) patient.gender = dto.gender ?? null;
    if (dto.state !== undefined) patient.state = dto.state ?? null;
    if (dto.postalCode !== undefined)
      patient.postalCode = dto.postalCode ?? null;
    if (dto.source !== undefined) patient.source = dto.source;
    if (dto.marketingConsent !== undefined) {
      patient.marketingConsent = dto.marketingConsent;
    }
    if (dto.history !== undefined) {
      patient.history = {
        ...patient.history,
        ...Object.fromEntries(
          Object.entries(dto.history).filter(
            ([, value]) => value !== undefined,
          ),
        ),
      };
    }
    if (dto.fiscal !== undefined) {
      patient.fiscal = dto.fiscal ? { ...dto.fiscal } : null;
    }
    if (dto.acceptPrivacy) patient.privacyAcceptedAt ??= new Date();
  }
}
