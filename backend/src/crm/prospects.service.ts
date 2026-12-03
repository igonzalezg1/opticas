import { Injectable } from '@nestjs/common';
import { IsNull, type EntityManager } from 'typeorm';
import { Patient, PatientSource } from '../patients/patient.entity';
import { FollowUp, FollowUpType } from './follow-up.entity';

export interface ContactInput {
  opticaId: number;
  branchId?: number | null;
  name: string;
  /** 10 dígitos. */
  phone: string;
  email?: string | null;
  source?: PatientSource;
  privacyAcceptedAt?: Date | null;
}

export interface FollowUpInput {
  opticaId: number;
  branchId?: number | null;
  patientId: number;
  type: FollowUpType;
  /** `YYYY-MM-DD`. */
  dueOn: string;
  note?: string | null;
  refType?: string | null;
  refId?: number | null;
}

/** Lo que el portal, las ventas y los exámenes necesitan de los clientes sin depender entre sí. */
@Injectable()
export class ProspectsService {
  /**
   * El cliente de esa óptica y sucursal con ese teléfono; si no existe se crea como prospecto.
   * Cada paciente es de una sola sucursal, así que el de otra no se reutiliza. No pisa los datos
   * de un paciente que ya existía.
   */
  async upsertByPhone(
    manager: EntityManager,
    input: ContactInput,
  ): Promise<Patient> {
    const existing = await manager.findOne(Patient, {
      where: [
        {
          opticaId: input.opticaId,
          phone: input.phone,
          active: true,
          branchId: input.branchId ?? IsNull(),
        },
        {
          opticaId: input.opticaId,
          phone: input.phone,
          active: true,
          branchId: IsNull(),
        },
      ],
      order: { id: 'ASC' },
    });
    if (existing) {
      existing.branchId ??= input.branchId ?? null;
      if (!existing.email && input.email) existing.email = input.email;
      existing.privacyAcceptedAt ??= input.privacyAcceptedAt ?? null;
      return manager.save(existing);
    }
    const [firstName, ...rest] = input.name.trim().split(/\s+/);
    return manager.save(
      manager.create(Patient, {
        opticaId: input.opticaId,
        branchId: input.branchId ?? null,
        firstName,
        lastName: rest.join(' '),
        phone: input.phone,
        email: input.email ?? null,
        source: input.source ?? 'portal',
        isProspect: true,
        privacyAcceptedAt: input.privacyAcceptedAt ?? null,
      }),
    );
  }

  /** Deja de ser prospecto en cuanto compra o se examina. */
  async markAsPatient(
    manager: EntityManager,
    patientId: number,
  ): Promise<void> {
    await manager.update(
      Patient,
      { id: patientId, isProspect: true },
      { isProspect: false },
    );
  }

  /**
   * Agenda un seguimiento. Si ya hay uno pendiente del mismo tipo y origen para ese cliente, lo
   * actualiza en vez de duplicarlo.
   */
  async scheduleFollowUp(
    manager: EntityManager,
    input: FollowUpInput,
  ): Promise<FollowUp> {
    const existing = await manager.findOne(FollowUp, {
      where: {
        opticaId: input.opticaId,
        patientId: input.patientId,
        type: input.type,
        status: 'pending',
        refType: input.refType ?? undefined,
        refId: input.refId ?? undefined,
      },
    });
    const followUp =
      existing ??
      manager.create(FollowUp, {
        opticaId: input.opticaId,
        patientId: input.patientId,
        type: input.type,
        refType: input.refType ?? null,
        refId: input.refId ?? null,
      });
    followUp.branchId = input.branchId ?? followUp.branchId ?? null;
    followUp.dueOn = input.dueOn;
    followUp.note = input.note ?? followUp.note ?? null;
    return manager.save(followUp);
  }

  /** Cierra los seguimientos pendientes de ese origen (p. ej. al venderse un apartado). */
  async closeFollowUps(
    manager: EntityManager,
    opticaId: number,
    refType: string,
    refId: number,
  ): Promise<void> {
    await manager.update(
      FollowUp,
      { opticaId, refType, refId, status: 'pending' },
      {
        status: 'done',
        doneAt: new Date(),
        result: 'Resuelto automáticamente',
      },
    );
  }
}
