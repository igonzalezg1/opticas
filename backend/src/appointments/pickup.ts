import { EntityManager, In } from 'typeorm';
import { Appointment, AppointmentStatus } from './appointment.entity';

/** Una cita de recoger está "activa" mientras no se atiende ni se cancela. */
export const ACTIVE_PICKUP_STATUSES: AppointmentStatus[] = [
  'scheduled',
  'confirmed',
];

/** Se llama en la misma transacción que libera el apartado (rechazo, cancelación, vencimiento). */
export async function cancelPickups(
  manager: EntityManager,
  reservationIds: number[],
): Promise<void> {
  if (!reservationIds.length) return;
  await manager.update(
    Appointment,
    { reservationId: In(reservationIds), status: In(ACTIVE_PICKUP_STATUSES) },
    { status: 'cancelled' },
  );
}

/** Se llama en la misma transacción que convierte el apartado en venta. */
export async function completePickups(
  manager: EntityManager,
  reservationId: number,
): Promise<void> {
  await manager.update(
    Appointment,
    {
      reservationId,
      status: In([...ACTIVE_PICKUP_STATUSES, 'arrived' as const]),
    },
    { status: 'done' },
  );
}
