import { TimelineItem } from '../../core/models/clinic';
import { dayIn } from '../../core/utils/clinic';

export interface TimelineTarget {
  name: string;
  params: object;
}

export const TIMELINE_ICONS: Record<TimelineItem['type'], string> = {
  exam: 'eye',
  sale: 'shopping-bag',
  lab_order: 'beaker',
  reservation: 'inbox-arrow-down',
  appointment: 'calendar-days',
};

/** Pantalla a la que lleva cada renglón del historial. */
export function timelineTarget(item: TimelineItem, timeZone: string): TimelineTarget {
  switch (item.type) {
    case 'exam':
      return { name: 'Exam', params: { id: item.id } };
    case 'sale':
      return { name: 'Sale', params: { id: item.id } };
    case 'lab_order':
      return { name: 'LabOrder', params: { id: item.id } };
    case 'reservation':
      return { name: 'Reservation', params: { id: item.id } };
    case 'appointment':
      return { name: 'Agenda', params: { date: dayIn(item.at, timeZone) } };
  }
}
