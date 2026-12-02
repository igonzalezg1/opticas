import {
  addMonths,
  daySlots,
  monthTitle,
  monthWeeks,
  toMinutes,
  weekdayDayMonth,
  weekOf,
} from './calendar';

describe('calendario', () => {
  it('arma las semanas completas del mes empezando en lunes', () => {
    const weeks = monthWeeks('2026-03-14');
    // Marzo 2026 empieza en domingo: la primera semana trae seis días de febrero.
    expect(weeks[0][0]).toBe('2026-02-23');
    expect(weeks[0][6]).toBe('2026-03-01');
    expect(weeks[weeks.length - 1][0]).toBe('2026-03-30');
    expect(weeks).toHaveLength(6);
  });

  it('la semana va de lunes a domingo', () => {
    expect(weekOf('2026-03-14')).toEqual([
      '2026-03-09',
      '2026-03-10',
      '2026-03-11',
      '2026-03-12',
      '2026-03-13',
      '2026-03-14',
      '2026-03-15',
    ]);
  });

  it('cambia de mes sin saltarse meses cortos', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-03-14', -3)).toBe('2025-12-14');
  });

  it('formatea títulos', () => {
    expect(monthTitle('2026-03-14')).toBe('Marzo 2026');
    expect(weekdayDayMonth('2026-03-14')).toBe('Sáb · 14 Mar');
  });
});

describe('horarios', () => {
  const base = { open: toMinutes('09:00'), close: toMinutes('11:00'), step: 30 };

  it('marca ocupadas las horas que se encimarían con otra cita', () => {
    const slots = daySlots({
      ...base,
      duration: 45,
      taken: [[toMinutes('10:00'), toMinutes('10:30')]],
    });
    expect(slots.map((slot) => [slot.time, slot.busy, slot.unavailable])).toEqual([
      ['09:00', false, false],
      // 9:30 + 45 min termina 10:15, encima de la de las 10:00.
      ['09:30', true, false],
      ['10:00', true, false],
      // Justo al terminar la otra sí cabe, pero no antes del cierre.
      ['10:30', false, true],
    ]);
  });

  it('hoy no deja elegir horas que ya pasaron', () => {
    const slots = daySlots({ ...base, duration: 30, taken: [], now: toMinutes('09:40') });
    expect(slots.filter((slot) => !slot.unavailable).map((slot) => slot.time)).toEqual([
      '10:00',
      '10:30',
    ]);
  });
});
