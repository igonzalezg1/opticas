import { describe, expect, it } from 'vitest';
import { Appointment } from '../models/clinic';
import {
  countsByDay,
  daysBetween,
  dayIn,
  defaultNextExam,
  groupByDay,
  nextStatuses,
  weekRange,
} from './clinic';

const appointment = (id: number, startsAt: string, status: Appointment['status']) =>
  ({ id, startsAt, status }) as Appointment;

describe('clinic', () => {
  it('calcula el día local de un instante', () => {
    expect(dayIn('2026-03-14T02:30:00Z', 'America/Mexico_City')).toBe('2026-03-13');
    expect(dayIn('2026-03-14T02:30:00Z', 'America/Tijuana')).toBe('2026-03-13');
    expect(dayIn('2026-03-14T08:30:00Z', 'America/Cancun')).toBe('2026-03-14');
  });

  it('cuenta días y propone la revisión anual', () => {
    expect(daysBetween('2026-03-14', '2026-03-10')).toBe(-4);
    expect(defaultNextExam('2026-03-14')).toBe('2027-03-14');
    expect(defaultNextExam('2024-02-29')).toBe('2025-02-28');
  });

  it('agrupa las citas por día de la sucursal', () => {
    const items = [
      appointment(1, '2026-03-14T17:00:00Z', 'scheduled'),
      appointment(2, '2026-03-14T15:00:00Z', 'confirmed'),
      appointment(3, '2026-03-15T15:00:00Z', 'cancelled'),
    ];
    const grouped = groupByDay(items, 'America/Mexico_City');
    expect(grouped['2026-03-14'].map((item) => item.id)).toEqual([2, 1]);
    expect(countsByDay(items, 'America/Mexico_City')).toEqual({ '2026-03-14': 2 });
  });

  it('da la semana de lunes a domingo', () => {
    expect(weekRange('2026-03-14')).toEqual({ from: '2026-03-09', to: '2026-03-15' });
    expect(weekRange('2026-03-15')).toEqual({ from: '2026-03-09', to: '2026-03-15' });
  });

  it('solo ofrece cambios de estado válidos', () => {
    expect(nextStatuses('done')).toEqual([]);
    expect(nextStatuses('cancelled')).toEqual([]);
    expect(nextStatuses('scheduled')[0]).toBe('confirmed');
  });
});
