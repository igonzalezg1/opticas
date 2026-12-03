import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BranchesService } from '../branches/branches.service';
import type { AuthUser } from '../common/auth';
import { addDays, localDate } from '../common/dates';
import { opticaOf } from '../common/optica-staff';
import { Optica } from '../opticas/optica.entity';
import { Patient, patientFullName } from '../patients/patient.entity';
import { FollowUp } from './follow-up.entity';
import { birthdayWhatsapp } from './whatsapp-messages';

const WEEK_DAYS = 7;

const isLeapYear = (year: number) =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

@Injectable()
export class CrmService {
  constructor(
    @InjectRepository(Patient) private readonly patients: Repository<Patient>,
    @InjectRepository(FollowUp)
    private readonly followUps: Repository<FollowUp>,
    @InjectRepository(Optica) private readonly opticas: Repository<Optica>,
    private readonly branches: BranchesService,
  ) {}

  async birthdays(user: AuthUser, branchId: number | undefined, days: number) {
    const opticaId = opticaOf(user);
    const branch = await this.branches.resolve(user, branchId);
    const today = localDate(new Date(), branch.timezone);
    const optica = await this.opticas.findOneByOrFail({ id: opticaId });
    return this.birthdaysBetween(user, today, days, optica.name);
  }

  async summary(user: AuthUser, branchId: number | undefined) {
    const opticaId = opticaOf(user);
    const branch = await this.branches.resolve(user, branchId);
    const today = localDate(new Date(), branch.timezone);
    const pending = () => {
      const builder = this.followUps
        .createQueryBuilder('followUp')
        .innerJoin('followUp.patient', 'patient')
        .where('followUp.opticaId = :opticaId', { opticaId })
        .andWhere(`followUp.status = 'pending'`)
        .andWhere('patient.active = true');
      if (user.branchId) {
        builder.andWhere('followUp.branchId = :branchId', {
          branchId: user.branchId,
        });
      } else if (branchId) {
        builder.andWhere(
          '(followUp.branchId = :branchId OR followUp.branchId IS NULL)',
          { branchId: branch.id },
        );
      }
      return builder;
    };
    const prospects = this.patients
      .createQueryBuilder('patient')
      .where('patient.opticaId = :opticaId', { opticaId })
      .andWhere('patient.active = true AND patient.isProspect = true')
      .andWhere(
        `NOT EXISTS (SELECT 1 FROM follow_ups f WHERE f."patientId" = patient.id AND f.status = 'done')`,
      );
    if (user.branchId) {
      prospects.andWhere('patient.branchId = :branchId', {
        branchId: user.branchId,
      });
    }
    const [followUpsToday, overdue, uncontactedProspects, birthdays] =
      await Promise.all([
        pending().andWhere('followUp.dueOn = :today', { today }).getCount(),
        pending().andWhere('followUp.dueOn < :today', { today }).getCount(),
        prospects.getCount(),
        this.birthdaysBetween(user, today, WEEK_DAYS, ''),
      ]);
    return {
      followUpsToday,
      overdue,
      birthdaysThisWeek: birthdays.length,
      uncontactedProspects,
    };
  }

  private async birthdaysBetween(
    user: AuthUser,
    today: string,
    days: number,
    opticaName: string,
  ) {
    const dateByKey = new Map<string, { date: string; offset: number }>();
    for (let offset = 0; offset <= days; offset += 1) {
      const date = addDays(today, offset);
      const key = date.slice(5);
      if (!dateByKey.has(key)) dateByKey.set(key, { date, offset });
      // Quien nació un 29 de febrero lo celebra el 28 en los años que no son bisiestos.
      if (key === '02-28' && !isLeapYear(Number(date.slice(0, 4)))) {
        dateByKey.set('02-29', { date, offset });
      }
    }
    const builder = this.patients
      .createQueryBuilder('patient')
      .where('patient.opticaId = :opticaId', { opticaId: opticaOf(user) })
      .andWhere('patient.active = true AND patient.birthDate IS NOT NULL')
      .andWhere(`to_char(patient."birthDate", 'MM-DD') IN (:...keys)`, {
        keys: [...dateByKey.keys()],
      });
    if (user.branchId) {
      builder.andWhere('patient.branchId = :branchId', {
        branchId: user.branchId,
      });
    }
    const found = await builder.getMany();
    return found
      .flatMap((patient) => {
        const target = dateByKey.get((patient.birthDate as string).slice(5));
        if (!target) return [];
        const turns =
          Number(target.date.slice(0, 4)) -
          Number((patient.birthDate as string).slice(0, 4));
        if (turns <= 0) return [];
        return [
          {
            date: target.date,
            daysUntil: target.offset,
            turns,
            patient: {
              id: patient.id,
              fullName: patientFullName(patient),
              phone: patient.phone,
              birthDate: patient.birthDate as string,
              marketingConsent: patient.marketingConsent,
            },
            whatsapp: birthdayWhatsapp(patient, opticaName),
          },
        ];
      })
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.patient.fullName.localeCompare(b.patient.fullName),
      );
  }
}
