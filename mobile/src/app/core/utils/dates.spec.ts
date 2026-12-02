import { ageFrom, calendarDate, sessionWhen, shortDay } from './dates';

describe('fechas del expediente', () => {
  it('calcula la edad según si ya pasó el cumpleaños', () => {
    expect(ageFrom('1993-08-22', new Date(2026, 7, 21))).toBe(32);
    expect(ageFrom('1993-08-22', new Date(2026, 7, 22))).toBe(33);
  });

  it('formatea fechas como en el diseño', () => {
    expect(calendarDate('1993-08-22')).toBe('22 / Ago / 1993');
    expect(shortDay('2026-03-14T17:00:00Z', 'America/Mexico_City')).toBe('14 MAR');
    expect(sessionWhen('2026-03-16T17:00:00Z', 'America/Mexico_City')).toBe('Lun 16 / Mar · 11:00');
  });
});
