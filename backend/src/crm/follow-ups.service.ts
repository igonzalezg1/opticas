import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { BranchesService } from '../branches/branches.service';
import type { AuthUser } from '../common/auth';
import { branchFilter } from '../common/branch-scope';
import { localDate } from '../common/dates';
import { opticaOf } from '../common/optica-staff';
import { Page, pageOf, toPage } from '../common/pagination';
import { Optica } from '../opticas/optica.entity';
import { patientFullName } from '../patients/patient.entity';
import { PatientsService } from '../patients/patients.service';
import {
  CreateFollowUpDto,
  FollowUpDoneDto,
  ListFollowUpsQueryDto,
  SnoozeFollowUpDto,
} from './dto/follow-up.dto';
import { FollowUp } from './follow-up.entity';
import { followUpWhatsapp } from './whatsapp-messages';

@Injectable()
export class FollowUpsService {
  constructor(
    @InjectRepository(FollowUp)
    private readonly followUps: Repository<FollowUp>,
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    private readonly branches: BranchesService,
    private readonly patients: PatientsService,
  ) {}

  async list(user: AuthUser, query: ListFollowUpsQueryDto) {
    const opticaId = opticaOf(user);
    const branch = await this.branches.resolve(user, query.branchId);
    const today = localDate(new Date(), branch.timezone);
    const status = query.status ?? 'pending';
    const due = query.due ?? (status === 'pending' ? 'current' : 'all');
    const { skip, limit } = pageOf(query);

    const builder = this.followUps
      .createQueryBuilder('followUp')
      .innerJoinAndSelect('followUp.patient', 'patient')
      .where('followUp.opticaId = :opticaId', { opticaId })
      .andWhere('patient.active = true');
    if (status !== 'all') {
      builder.andWhere('followUp.status = :status', { status });
    }
    if (query.type)
      builder.andWhere('followUp.type = :type', { type: query.type });
    if (query.patientId) {
      builder.andWhere('followUp.patientId = :patientId', {
        patientId: query.patientId,
      });
    }
    if (user.branchId) {
      builder.andWhere('followUp.branchId = :branchId', {
        branchId: user.branchId,
      });
    } else if (query.branchId) {
      builder.andWhere(
        '(followUp.branchId = :branchId OR followUp.branchId IS NULL)',
        { branchId: branch.id },
      );
    }
    const comparison = {
      current: '<=',
      today: '=',
      overdue: '<',
      upcoming: '>',
    }[due as string];
    if (comparison) {
      builder.andWhere(`followUp.dueOn ${comparison} :today`, { today });
    }
    const [items, total] = await builder
      .orderBy('followUp.dueOn', 'ASC')
      .addOrderBy('followUp.id', 'ASC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    const opticaName = await this.opticaName(opticaId);
    const page: Page<ReturnType<FollowUpsService['view']>> = toPage(
      items.map((item) => this.view(item, opticaName)),
      total,
      query,
    );
    return page;
  }

  async create(user: AuthUser, dto: CreateFollowUpDto) {
    const opticaId = opticaOf(user);
    const patient = await this.patients.findOwned(user, dto.patientId);
    const branch = await this.branches.resolve(user);
    this.assertNotPast(dto.dueOn, localDate(new Date(), branch.timezone));
    const saved = await this.followUps.save(
      this.followUps.create({
        opticaId,
        branchId: branch.id,
        patientId: patient.id,
        type: 'custom',
        dueOn: dto.dueOn,
        status: 'pending',
        note: dto.note.trim(),
      }),
    );
    return this.viewOf(opticaId, saved.id);
  }

  async done(user: AuthUser, id: number, dto: FollowUpDoneDto) {
    return this.close(user, id, {
      status: 'done',
      result: dto.result?.trim() || null,
      doneAt: new Date(),
      doneByUserId: user.id,
    });
  }

  async dismiss(user: AuthUser, id: number) {
    return this.close(user, id, {
      status: 'dismissed',
      doneAt: new Date(),
      doneByUserId: user.id,
    });
  }

  async snooze(user: AuthUser, id: number, dto: SnoozeFollowUpDto) {
    const branch = await this.branches.resolve(user);
    this.assertNotPast(dto.dueOn, localDate(new Date(), branch.timezone));
    return this.close(user, id, { dueOn: dto.dueOn });
  }

  private assertNotPast(dueOn: string, today: string): void {
    if (dueOn < today) {
      throw new BadRequestException('La fecha no puede ser anterior a hoy');
    }
  }

  private async close(
    user: AuthUser,
    id: number,
    changes: QueryDeepPartialEntity<FollowUp>,
  ) {
    const opticaId = opticaOf(user);
    const scope = { id, opticaId, ...branchFilter(user) };
    const result = await this.followUps.update(
      { ...scope, status: 'pending' },
      changes,
    );
    if (!result.affected) {
      const exists = await this.followUps.existsBy(scope);
      if (!exists) throw new NotFoundException('Seguimiento no encontrado');
      throw new ConflictException({
        message: 'Este seguimiento ya no está pendiente',
        code: 'NOT_PENDING',
      });
    }
    return this.viewOf(opticaId, id);
  }

  private async viewOf(opticaId: number, id: number) {
    const followUp = await this.followUps.findOneOrFail({
      where: { id, opticaId },
      relations: { patient: true },
    });
    return this.view(followUp, await this.opticaName(opticaId));
  }

  private async opticaName(opticaId: number): Promise<string> {
    return (await this.opticas.findOneByOrFail({ id: opticaId })).name;
  }

  private view(followUp: FollowUp, opticaName: string) {
    const patient = followUp.patient;
    return {
      id: followUp.id,
      type: followUp.type,
      status: followUp.status,
      dueOn: followUp.dueOn,
      note: followUp.note,
      result: followUp.result,
      refType: followUp.refType,
      refId: followUp.refId,
      branchId: followUp.branchId,
      doneAt: followUp.doneAt,
      createdAt: followUp.createdAt,
      patient: patient
        ? {
            id: patient.id,
            fullName: patientFullName(patient),
            phone: patient.phone,
            marketingConsent: patient.marketingConsent,
          }
        : null,
      whatsapp: patient
        ? followUpWhatsapp(followUp.type, patient, opticaName, followUp.note)
        : null,
    };
  }
}
