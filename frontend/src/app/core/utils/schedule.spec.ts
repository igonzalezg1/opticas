import {
  defaultSchedule,
  nextRange,
  rangesOn,
  scheduleError,
  typedTime,
} from './schedule';

describe('horario de atención', () => {
  it('el horario inicial abre de lunes a viernes', () => {
    const schedule = defaultSchedule();
    // 2026-03-13 es viernes y 2026-03-14, sábado.
    expect(rangesOn(schedule, '2026-03-13')).toEqual([[540, 1080]]);
    expect(rangesOn(schedule, '2026-03-14')).toEqual([]);
  });

  it('un día cerrado no atiende aunque toque', () => {
    const schedule = { ...defaultSchedule(), closedDates: ['2026-03-13'] };
    expect(rangesOn(schedule, '2026-03-13')).toEqual([]);
  });

  it('propone el siguiente tramo después del último cierre', () => {
    expect(nextRange([])).toEqual({ from: '09:00', to: '18:00' });
    expect(nextRange([{ from: '09:00', to: '14:00' }])).toEqual({ from: '16:00', to: '19:00' });
    expect(nextRange([{ from: '09:00', to: '22:30' }])).toEqual({ from: '22:00', to: '23:59' });
  });

  it('encuentra el primer problema del horario', () => {
    const schedule = defaultSchedule();
    expect(scheduleError(schedule)).toBeNull();
    schedule.week[1] = [{ from: '9:00', to: '18:00' }];
    expect(scheduleError(schedule)).toEqual({ error: 'time', day: 1 });
    schedule.week[1] = [{ from: '18:00', to: '09:00' }];
    expect(scheduleError(schedule)).toEqual({ error: 'order', day: 1 });
    schedule.week[1] = [
      { from: '15:00', to: '19:00' },
      { from: '09:00', to: '16:00' },
    ];
    expect(scheduleError(schedule)).toEqual({ error: 'overlap', day: 1 });
    expect(scheduleError({ week: schedule.week.map(() => []), closedDates: [] })).toEqual({
      error: 'empty',
      day: null,
    });
  });

  it('pone los dos puntos al escribir la hora', () => {
    expect(typedTime('9')).toBe('9');
    expect(typedTime('0930')).toBe('09:30');
    expect(typedTime('09:3')).toBe('09:3');
    expect(typedTime('093012')).toBe('09:30');
  });
});
