import { EntityManager } from 'typeorm';
import { Appointment, AppointmentStatus } from './appointment.entity';

/** Una cita de recoger está "activa" mientras no se atiende ni se cancela. */
export const ACTIVE_PICKUP_STATUSES: AppointmentStatus[] = [
  'scheduled',
  'confirmed',
];

export type ChangedPickup = Pick<
  Appointment,
  'id' | 'opticaId' | 'branchId' | 'startsAt' | 'status'
>;

const CHANGED_COLUMNS = ['id', 'opticaId', 'branchId', 'startsAt', 'status'];

async function moveOpenPickups(
  manager: EntityManager,
  reservationIds: number[],
  from: AppointmentStatus[],
  to: AppointmentStatus,
): Promise<ChangedPickup[]> {
  if (!reservationIds.length) return [];
  const result = await manager
    .createQueryBuilder()
    .update(Appointment)
    .set({ status: to })
    .where('"reservationId" IN (:...reservationIds) AND status IN (:...from)', {
      reservationIds,
      from,
    })
    .returning(CHANGED_COLUMNS)
    .execute();
  return result.raw as ChangedPickup[];
}

/**
 * Se llama en la misma transacción que libera el apartado (rechazo, cancelación, vencimiento).
 * Regresa las citas que cambiaron para avisarlas.
 */
export function cancelPickups(
  manager: EntityManager,
  reservationIds: number[],
): Promise<ChangedPickup[]> {
  return moveOpenPickups(
    manager,
    reservationIds,
    ACTIVE_PICKUP_STATUSES,
    'cancelled',
  );
}

/** Se llama en la misma transacción que convierte el apartado en venta. */
export function completePickups(
  manager: EntityManager,
  reservationId: number,
): Promise<ChangedPickup[]> {
  return moveOpenPickups(
    manager,
    [reservationId],
    [...ACTIVE_PICKUP_STATUSES, 'arrived'],
    'done',
  );
}
