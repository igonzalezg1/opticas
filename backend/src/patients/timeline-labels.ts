import type {
  AppointmentStatus,
  AppointmentType,
} from '../appointments/appointment.entity';
import type { LabOrderStatus } from '../lab/lab-order.entity';
import type { ReservationStatus } from '../portal/reservation.entity';
import type { SaleStatus } from '../sales/sale.entity';

export const SALE_STATUS_LABELS: Record<SaleStatus, string> = {
  quote: 'Cotización',
  open: 'Con saldo',
  paid: 'Pagada',
  cancelled: 'Cancelada',
};

export const LAB_STATUS_LABELS: Record<LabOrderStatus, string> = {
  ordered: 'Pedido',
  in_lab: 'En laboratorio',
  beveling: 'Biselado',
  ready: 'Lista para entregar',
  delivered: 'Entregada',
  cancelled: 'Cancelada',
};

export const RESERVATION_STATUS_LABELS: Record<ReservationStatus, string> = {
  pending: 'Por confirmar',
  confirmed: 'Confirmado',
  rejected: 'Rechazado',
  cancelled: 'Cancelado',
  expired: 'Vencido',
  fulfilled: 'Convertido en venta',
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Agendada',
  confirmed: 'Confirmada',
  arrived: 'Llegó',
  done: 'Atendida',
  cancelled: 'Cancelada',
  no_show: 'No asistió',
};

export const APPOINTMENT_TYPE_LABELS: Record<AppointmentType, string> = {
  exam: 'Examen de la vista',
  pickup: 'Recoger lentes',
  adjustment: 'Ajuste',
  contact_lens: 'Lentes de contacto',
  other: 'Otro',
};
