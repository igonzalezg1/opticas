import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, MoreThan, Not, Repository } from 'typeorm';
import { Branch } from '../branches/branch.entity';
import { BranchesService } from '../branches/branches.service';
import type { AuthUser } from '../common/auth';
import { branchFilter, canSeeBranch } from '../common/branch-scope';
import { addMonths, localDate } from '../common/dates';
import { opticaOf } from '../common/optica-staff';
import { FollowUp } from '../crm/follow-up.entity';
import { ProspectsService } from '../crm/prospects.service';
import { imageUrl } from '../media/media.service';
import { Optica } from '../opticas/optica.entity';
import { ageOn } from '../patients/patient-utils';
import { patientFullName } from '../patients/patient.entity';
import { PatientsService } from '../patients/patients.service';
import { User, UserRole } from '../users/user.entity';
import { CreateExamDto, UpdateExamDto } from './dto/exam.dto';
import { Exam } from './exam.entity';
import {
  normalizeContactLens,
  normalizePrescription,
} from './prescription-validation';

const FUTURE_TOLERANCE_MS = 5 * 60_000;

const toIop = (value: number | null | undefined): string | null =>
  value === null || value === undefined ? null : value.toFixed(1);

const fromIop = (value: string | null): number | null =>
  value === null ? null : Number(value);

@Injectable()
export class ExamsService {
  constructor(
    @InjectRepository(Exam) private readonly exams: Repository<Exam>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    @InjectRepository(Branch) private readonly branchRepo: Repository<Branch>,
    private readonly patients: PatientsService,
    private readonly branches: BranchesService,
    private readonly prospects: ProspectsService,
  ) {}

  async create(user: AuthUser, dto: CreateExamDto) {
    const opticaId = opticaOf(user);
    const patient = await this.patients.findOwned(user, dto.patientId);
    const branch = await this.branches.resolve(user, dto.branchId);
    const optometristId = await this.resolveOptometrist(
      user,
      dto.optometristId,
    );
    const prescription = normalizePrescription(dto.prescription);
    const previousPrescription = dto.previousPrescription
      ? normalizePrescription(dto.previousPrescription)
      : null;
    const examinedAt = this.parseExamDate(dto.examinedAt);
    const examDay = localDate(examinedAt, branch.timezone);
    const nextExamOn =
      dto.nextExamOn === undefined ? addMonths(examDay, 12) : dto.nextExamOn;

    const exam = await this.exams.manager.transaction(async (manager) => {
      const saved = await manager.save(
        manager.create(Exam, {
          opticaId,
          branchId: branch.id,
          patientId: patient.id,
          optometristId,
          examinedAt,
          reason: dto.reason?.trim() || null,
          previousPrescription,
          acuity: dto.acuity ?? {},
          prescription,
          keratometry: dto.keratometry ?? null,
          iopRight: toIop(dto.iopRight),
          iopLeft: toIop(dto.iopLeft),
          contactLens: dto.contactLens
            ? normalizeContactLens(dto.contactLens)
            : null,
          diagnosis: dto.diagnosis?.trim() || null,
          recommendation: dto.recommendation?.trim() || null,
          nextExamOn,
          notes: dto.notes?.trim() || null,
        }),
      );
      await this.prospects.markAsPatient(manager, patient.id);
      if (await this.isLatest(manager, saved)) {
        await manager.update(
          FollowUp,
          {
            opticaId,
            patientId: patient.id,
            type: 'annual_exam',
            status: 'pending',
            refId: Not(saved.id),
          },
          { status: 'dismissed', result: 'Se hizo un examen más reciente' },
        );
        if (nextExamOn) await this.scheduleAnnual(manager, saved, nextExamOn);
      }
      return saved;
    });
    return (await this.views([exam]))[0];
  }

  async listForPatient(user: AuthUser, patientId: number) {
    const opticaId = opticaOf(user);
    await this.patients.findOwned(user, patientId);
    const exams = await this.exams.find({
      where: { opticaId, patientId, ...branchFilter(user) },
      order: { examinedAt: 'DESC', id: 'DESC' },
    });
    return this.views(exams);
  }

  async detail(user: AuthUser, id: number) {
    const exam = await this.findOwned(user, id);
    return (await this.views([exam]))[0];
  }

  async update(user: AuthUser, id: number, dto: UpdateExamDto) {
    const opticaId = opticaOf(user);
    const exam = await this.findOwned(user, id);
    if (dto.optometristId !== undefined) {
      exam.optometristId = await this.resolveOptometrist(
        user,
        dto.optometristId,
      );
    }
    if (dto.examinedAt !== undefined) {
      exam.examinedAt = this.parseExamDate(dto.examinedAt);
    }
    if (dto.prescription) {
      exam.prescription = normalizePrescription(dto.prescription);
    }
    if (dto.previousPrescription !== undefined) {
      exam.previousPrescription = dto.previousPrescription
        ? normalizePrescription(dto.previousPrescription)
        : null;
    }
    if (dto.reason !== undefined) exam.reason = dto.reason?.trim() || null;
    if (dto.acuity !== undefined) exam.acuity = dto.acuity ?? {};
    if (dto.keratometry !== undefined) {
      exam.keratometry = dto.keratometry ?? null;
    }
    if (dto.iopRight !== undefined) exam.iopRight = toIop(dto.iopRight);
    if (dto.iopLeft !== undefined) exam.iopLeft = toIop(dto.iopLeft);
    if (dto.contactLens !== undefined) {
      exam.contactLens = dto.contactLens
        ? normalizeContactLens(dto.contactLens)
        : null;
    }
    if (dto.diagnosis !== undefined) {
      exam.diagnosis = dto.diagnosis?.trim() || null;
    }
    if (dto.recommendation !== undefined) {
      exam.recommendation = dto.recommendation?.trim() || null;
    }
    if (dto.notes !== undefined) exam.notes = dto.notes?.trim() || null;
    const moveFollowUp = dto.nextExamOn !== undefined;
    if (moveFollowUp) exam.nextExamOn = dto.nextExamOn ?? null;

    const saved = await this.exams.manager.transaction(async (manager) => {
      const result = await manager.save(exam);
      if (moveFollowUp && (await this.isLatest(manager, result))) {
        if (result.nextExamOn) {
          await this.scheduleAnnual(manager, result, result.nextExamOn);
        } else {
          await manager.update(
            FollowUp,
            {
              opticaId,
              refType: 'exam',
              refId: result.id,
              status: 'pending',
            },
            { status: 'dismissed', result: 'Se quitó la siguiente revisión' },
          );
        }
      }
      return result;
    });
    return (await this.views([saved]))[0];
  }

  async print(user: AuthUser, id: number) {
    const opticaId = opticaOf(user);
    const exam = await this.findOwned(user, id);
    const [optica, branch, patient, optometrist] = await Promise.all([
      this.opticas.findOneByOrFail({ id: opticaId }),
      this.branchRepo.findOneByOrFail({ id: exam.branchId, opticaId }),
      this.patients.findOwned(user, exam.patientId),
      this.users.findOneBy({ id: exam.optometristId }),
    ]);
    const examDay = localDate(exam.examinedAt, branch.timezone);
    return {
      optica: {
        name: optica.name,
        logo: optica.logoImageId
          ? { id: optica.logoImageId, url: imageUrl(optica.logoImageId) }
          : null,
        phone: optica.phone ?? branch.phone,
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
      patient: {
        id: patient.id,
        fullName: patientFullName(patient),
        age: ageOn(patient.birthDate, examDay),
      },
      optometrist: optometrist ? { name: optometrist.name } : null,
      examinedAt: exam.examinedAt,
      prescription: exam.prescription,
      recommendation: exam.recommendation,
      nextExamOn: exam.nextExamOn,
    };
  }

  private async findOwned(user: AuthUser, id: number): Promise<Exam> {
    const exam = await this.exams.findOneBy({ id, opticaId: opticaOf(user) });
    if (!exam || !canSeeBranch(user, exam.branchId)) {
      throw new NotFoundException('Examen no encontrado');
    }
    return exam;
  }

  private parseExamDate(raw: string | undefined): Date {
    const date = raw ? new Date(raw) : new Date();
    if (date.getTime() > Date.now() + FUTURE_TOLERANCE_MS) {
      throw new BadRequestException('La fecha del examen no puede ser futura');
    }
    return date;
  }

  private async resolveOptometrist(
    user: AuthUser,
    requested: number | undefined,
  ): Promise<number> {
    if (requested === undefined || requested === user.id) return user.id;
    if (user.role !== UserRole.Owner) {
      throw new ForbiddenException(
        'Solo el dueño puede registrar un examen a nombre de otro optometrista',
      );
    }
    const member = await this.users.findOneBy({
      id: requested,
      opticaId: opticaOf(user),
      active: true,
      role: In([UserRole.Optometrist, UserRole.Owner]),
    });
    if (!member) {
      throw new BadRequestException(
        'Ese optometrista no existe o no está activo en tu óptica',
      );
    }
    return member.id;
  }

  private async isLatest(manager: EntityManager, exam: Exam): Promise<boolean> {
    const newer = await manager.countBy(Exam, {
      opticaId: exam.opticaId,
      patientId: exam.patientId,
      examinedAt: MoreThan(exam.examinedAt),
    });
    return newer === 0;
  }

  private scheduleAnnual(
    manager: EntityManager,
    exam: Exam,
    dueOn: string,
  ): Promise<FollowUp> {
    return this.prospects.scheduleFollowUp(manager, {
      opticaId: exam.opticaId,
      branchId: exam.branchId,
      patientId: exam.patientId,
      type: 'annual_exam',
      dueOn,
      note: 'Revisión anual de la vista',
      refType: 'exam',
      refId: exam.id,
    });
  }

  private async views(exams: Exam[]) {
    const ids = [...new Set(exams.map((exam) => exam.optometristId))];
    const staff = ids.length ? await this.users.findBy({ id: In(ids) }) : [];
    const names = new Map(staff.map((member) => [member.id, member.name]));
    return exams.map((exam) => ({
      id: exam.id,
      patientId: exam.patientId,
      branchId: exam.branchId,
      optometrist: {
        id: exam.optometristId,
        name: names.get(exam.optometristId) ?? null,
      },
      examinedAt: exam.examinedAt,
      reason: exam.reason,
      previousPrescription: exam.previousPrescription,
      acuity: exam.acuity,
      prescription: exam.prescription,
      keratometry: exam.keratometry,
      iopRight: fromIop(exam.iopRight),
      iopLeft: fromIop(exam.iopLeft),
      contactLens: exam.contactLens,
      diagnosis: exam.diagnosis,
      recommendation: exam.recommendation,
      nextExamOn: exam.nextExamOn,
      notes: exam.notes,
      createdAt: exam.createdAt,
      updatedAt: exam.updatedAt,
    }));
  }
}
