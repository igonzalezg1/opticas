import type { EntityManager } from 'typeorm';
import type { Appointment } from '../appointments/appointment.entity';
import type { Reservation } from '../portal/reservation.entity';
import type { Audience } from './events';
import type { RealtimeService } from './realtime.service';

type ReservationRef = Pick<
  Reservation,
  'id' | 'code' | 'opticaId' | 'branchId' | 'customerUserId'
>;

type AppointmentRef = Pick<
  Appointment,
  'id' | 'opticaId' | 'branchId' | 'startsAt' | 'status'
>;

/** Cliente dueño del apartado y personal de su sucursal. */
export function reservationAudience(reservation: ReservationRef): Audience[] {
  return [
    ...(reservation.customerUserId
      ? [{ kind: 'user' as const, userId: reservation.customerUserId }]
      : []),
    {
      kind: 'optica',
      opticaId: reservation.opticaId,
      branchId: reservation.branchId,
    },
  ];
}

export function announceReservation(
  realtime: RealtimeService,
  manager: EntityManager | undefined,
  reservation: ReservationRef,
  status: string,
): void {
  realtime.publish(
    {
      type: 'reservation.updated',
      data: {
        reservationId: reservation.id,
        code: reservation.code,
        status,
        branchId: reservation.branchId,
      },
      audience: reservationAudience(reservation),
    },
    manager,
  );
}

export function announceAppointment(
  realtime: RealtimeService,
  manager: EntityManager | undefined,
  appointment: AppointmentRef,
): void {
  realtime.publish(
    {
      type: 'appointment.updated',
      data: {
        appointmentId: appointment.id,
        branchId: appointment.branchId,
        startsAt: appointment.startsAt,
        status: appointment.status,
      },
      audience: {
        kind: 'optica',
        opticaId: appointment.opticaId,
        branchId: appointment.branchId,
      },
    },
    manager,
  );
}
