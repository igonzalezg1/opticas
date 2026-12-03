import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Appointment } from '../src/appointments/appointment.entity';
import { AppointmentsService } from '../src/appointments/appointments.service';
import { zonedInstant } from '../src/appointments/zoned-time';
import { addDays, localDate } from '../src/common/dates';
import { Message } from '../src/notifications/message.entity';
import { Patient } from '../src/patients/patient.entity';
import {
  addStaff,
  bearer,
  createTestApp,
  registerOptica,
  repo,
  TestOptica,
  UserRole,
} from './helpers';

const TZ = 'America/Mexico_City';
const HOUR = 3_600_000;

describe('Agenda (e2e)', () => {
  let app: INestApplication<App>;
  let optica: TestOptica;
  let other: TestOptica;
  let opto1: { token: string; id: number };
  let opto2: { token: string; id: number };
  let seller: { token: string; id: number };
  let patientId: number;
  let day: string;
  const http = () => request(app.getHttpServer());
  const at = (time: number) => zonedInstant(day, time * 60, TZ).toISOString();
  const book = (token: string, body: Record<string, unknown>) =>
    http().post('/api/appointments').set(bearer(token)).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    optica = await registerOptica(app, 'Óptica Agenda', 'dueno@agenda.mx');
    other = await registerOptica(app, 'Óptica Vecina', 'dueno@vecina.mx');
    opto1 = await addStaff(app, optica, 'o1@agenda.mx', UserRole.Optometrist);
    opto2 = await addStaff(app, optica, 'o2@agenda.mx', UserRole.Optometrist);
    seller = await addStaff(app, optica, 'v@agenda.mx', UserRole.Seller);
    day = addDays(localDate(new Date(), TZ), 10);
    const patient = await repo(app, Patient).save({
      opticaId: optica.opticaId,
      branchId: optica.branchId,
      firstName: 'Mariana',
      lastName: 'Ríos',
      phone: '3311112222',
      email: 'mariana@agenda.mx',
    });
    patientId = patient.id;
  });

  afterAll(() => app.close());

  afterEach(() => jest.useRealTimers());

  describe('citas', () => {
    let first: number;
    let second: number;
    let walkIn: number;

    it('agenda una cita de un paciente con optometrista', async () => {
      const res = await book(seller.token, {
        patientId,
        optometristId: opto1.id,
        startsAt: at(10),
        durationMinutes: 60,
        notes: 'Primera vez',
      }).expect(201);
      first = res.body.id;
      expect(res.body).toMatchObject({
        status: 'scheduled',
        type: 'exam',
        patient: { id: patientId, fullName: 'Mariana Ríos' },
        optometrist: { id: opto1.id },
      });
      expect(
        Date.parse(res.body.endsAt as string) -
          Date.parse(res.body.startsAt as string),
      ).toBe(HOUR);
    });

    it('rechaza el traslape del mismo optometrista salvo con force', async () => {
      const taken = await book(seller.token, {
        patientId,
        optometristId: opto1.id,
        startsAt: at(10.5),
      }).expect(409);
      expect(taken.body).toMatchObject({
        code: 'SLOT_TAKEN',
        appointmentId: first,
      });
      const forced = await book(seller.token, {
        patientId,
        optometristId: opto1.id,
        startsAt: at(10.5),
        force: true,
      }).expect(201);
      second = forced.body.id;
      await book(seller.token, {
        patientId,
        optometristId: opto2.id,
        startsAt: at(10.5),
      }).expect(201);
      await book(seller.token, {
        patientId,
        optometristId: opto1.id,
        startsAt: at(10.75),
      }).expect(409);
      await book(seller.token, {
        patientId,
        optometristId: opto1.id,
        startsAt: at(11.5),
      }).expect(201);
    });

    it('sin optometrista choca con otra a la misma hora en la sucursal', async () => {
      await book(seller.token, { patientId, startsAt: at(10) }).expect(409);
      const res = await book(seller.token, {
        customerName: 'Pedro Sin Expediente',
        customerPhone: '33 4455 6677',
        startsAt: at(14),
        type: 'adjustment',
      }).expect(201);
      walkIn = res.body.id;
      expect(res.body).toMatchObject({
        patient: null,
        customerName: 'Pedro Sin Expediente',
        customerPhone: '3344556677',
        optometrist: null,
        type: 'adjustment',
      });
    });

    it('valida datos, pasado y óptica', async () => {
      await book(seller.token, { startsAt: at(15) }).expect(400);
      await book(seller.token, {
        customerName: 'X',
        customerPhone: '123',
        startsAt: at(15),
      }).expect(400);
      const past = await book(seller.token, {
        patientId,
        startsAt: new Date(Date.now() - HOUR).toISOString(),
      }).expect(400);
      expect(past.body.code).toBe('PAST_DATE');
      await book(other.token, { patientId, startsAt: at(15) }).expect(404);
      await book(seller.token, {
        patientId,
        optometristId: seller.id,
        startsAt: at(15),
      }).expect(400);
    });

    it('reagenda con la misma validación y reinicia el recordatorio', async () => {
      await http()
        .patch(`/api/appointments/${first}`)
        .set(bearer(seller.token))
        .send({ startsAt: at(11.5) })
        .expect(409);
      const moved = await http()
        .patch(`/api/appointments/${first}`)
        .set(bearer(seller.token))
        .send({ startsAt: at(16), type: 'contact_lens', notes: 'Cambió' })
        .expect(200);
      expect(moved.body).toMatchObject({
        type: 'contact_lens',
        notes: 'Cambió',
        reminderSentAt: null,
      });
      expect(moved.body.startsAt).toBe(at(16));
      await http()
        .patch(`/api/appointments/${first}`)
        .set(bearer(other.token))
        .send({ notes: 'ajena' })
        .expect(404);
    });

    it('calcula los huecos libres sin los ocupados', async () => {
      const forOpto1 = await http()
        .get('/api/appointments/availability')
        .query({ date: day, optometristId: opto1.id })
        .set(bearer(seller.token))
        .expect(200);
      const times = (forOpto1.body.slots as { time: string }[]).map(
        (slot) => slot.time,
      );
      expect(forOpto1.body.timezone).toBe(TZ);
      expect(times[0]).toBe('09:00');
      expect(times[times.length - 1]).toBe('18:30');
      expect(times).toContain('10:00');
      expect(times).not.toContain('10:30');
      expect(times).not.toContain('11:30');
      expect(times).not.toContain('16:00');
      expect(times).toContain('12:00');
      const long = await http()
        .get('/api/appointments/availability')
        .query({ date: day, durationMinutes: 60 })
        .set(bearer(seller.token))
        .expect(200);
      const longTimes = (long.body.slots as { time: string }[]).map(
        (slot) => slot.time,
      );
      expect(longTimes[longTimes.length - 1]).toBe('18:00');
      expect(longTimes).not.toContain('10:30');
      expect(longTimes).toContain('09:30');
    });

    it('cambia el estado y no reabre una cita cerrada', async () => {
      await http()
        .post(`/api/appointments/${second}/status`)
        .set(bearer(seller.token))
        .send({ status: 'cancelled' })
        .expect(200);
      const reused = await book(seller.token, {
        patientId,
        optometristId: opto1.id,
        startsAt: at(10.5),
      }).expect(201);
      expect(reused.body.id).toBeGreaterThan(second);
      const closed = await http()
        .post(`/api/appointments/${second}/status`)
        .set(bearer(seller.token))
        .send({ status: 'arrived' })
        .expect(409);
      expect(closed.body.code).toBe('INVALID_STATUS');
      await http()
        .post(`/api/appointments/${second}/status`)
        .set(bearer(seller.token))
        .send({ status: 'inventado' })
        .expect(400);
      await http()
        .post(`/api/appointments/${second}/status`)
        .set(bearer(other.token))
        .send({ status: 'done' })
        .expect(404);
    });

    it('lista por rango de fechas locales con la zona de la sucursal', async () => {
      const res = await http()
        .get('/api/appointments')
        .query({ from: day, to: day })
        .set(bearer(seller.token))
        .expect(200);
      expect(res.body).toMatchObject({ timezone: TZ, from: day, to: day });
      expect(res.body.items.length).toBeGreaterThanOrEqual(5);
      const starts = (res.body.items as { startsAt: string }[]).map((item) =>
        Date.parse(item.startsAt),
      );
      expect(starts).toEqual([...starts].sort((a, b) => a - b));
      const byOpto = await http()
        .get('/api/appointments')
        .query({ from: day, to: day, optometristId: opto2.id })
        .set(bearer(seller.token))
        .expect(200);
      expect(byOpto.body.items).toHaveLength(1);
      const cancelled = await http()
        .get('/api/appointments')
        .query({ from: day, to: day, status: 'cancelled' })
        .set(bearer(seller.token))
        .expect(200);
      expect(cancelled.body.items).toHaveLength(1);
      const empty = await http()
        .get('/api/appointments')
        .query({ from: addDays(day, 1), to: addDays(day, 2) })
        .set(bearer(seller.token))
        .expect(200);
      expect(empty.body.items).toHaveLength(0);
      await http()
        .get('/api/appointments')
        .query({ from: day, to: addDays(day, 62) })
        .set(bearer(seller.token))
        .expect(400);
      await http()
        .get('/api/appointments')
        .query({ from: addDays(day, 3), to: day })
        .set(bearer(seller.token))
        .expect(400);
    });

    it('el recordatorio manual sale por correo; sin correo solo da el enlace de WhatsApp', async () => {
      const res = await http()
        .post(`/api/appointments/${walkIn}/remind`)
        .set(bearer(seller.token))
        .expect(200);
      expect(res.body.sent).toBe(false);
      expect(res.body.reminderSentAt).toBeNull();
      expect(res.body.whatsappLink).toMatch(
        /^https:\/\/wa\.me\/523344556677\?text=/,
      );
      expect(res.body.body).toContain('Óptica Agenda');
      expect(res.body.body).toContain('a las 14:00');

      const withEmail = await book(seller.token, {
        patientId,
        startsAt: new Date(Date.now() + 30 * HOUR).toISOString(),
        force: true,
      }).expect(201);
      const reminded = await http()
        .post(`/api/appointments/${withEmail.body.id}/remind`)
        .set(bearer(seller.token))
        .expect(200);
      expect(reminded.body.sent).toBe(true);
      const messages = await repo(app, Message).find({
        where: { refType: 'appointment', refId: withEmail.body.id },
        order: { id: 'ASC' },
      });
      expect(messages).toHaveLength(2);
      expect(messages[0].body).toContain('Quedó agendada tu cita');
      expect(messages[1]).toMatchObject({
        channel: 'email',
        to: 'mariana@agenda.mx',
        opticaId: optica.opticaId,
      });
      expect(messages[1].body).toContain('Te recordamos tu cita');
      const stored = await repo(app, Appointment).findOneByOrFail({
        id: withEmail.body.id,
      });
      expect(stored.reminderSentAt).not.toBeNull();
      await http()
        .post(`/api/appointments/${walkIn}/remind`)
        .set(bearer(other.token))
        .expect(404);
      await http()
        .post(`/api/appointments/${second}/remind`)
        .set(bearer(seller.token))
        .expect(409);
    });

    it('los recordatorios automáticos son idempotentes y seguros en paralelo', async () => {
      const service = app.get(AppointmentsService);
      const soon = await book(seller.token, {
        patientId,
        startsAt: new Date(Date.now() + 2 * HOUR).toISOString(),
      }).expect(201);
      const results = await Promise.all([
        service.sendDueReminders(),
        service.sendDueReminders(),
      ]);
      expect(results[0] + results[1]).toBe(1);
      expect(await service.sendDueReminders()).toBe(0);
      const messages = await repo(app, Message).findBy({
        refType: 'appointment',
        refId: soon.body.id,
      });
      expect(
        messages.filter((item) => item.body.includes('Te recordamos')),
      ).toHaveLength(1);
    });
  });

  describe('zona horaria', () => {
    let bcnId: number;

    beforeAll(async () => {
      const branch = await http()
        .post('/api/branches')
        .set(bearer(optica.token))
        .send({ name: 'Tijuana', state: 'BCN', city: 'Tijuana' })
        .expect(201);
      bcnId = branch.body.id;
    });

    it('«hoy» y la disponibilidad respetan la zona de cada sucursal cerca de medianoche', async () => {
      // 06:30 UTC: en Tijuana (UTC-7) son las 23:30 del 1 de julio; en Ciudad de México ya es 2 de julio.
      jest.useFakeTimers({
        now: new Date('2026-07-02T06:30:00Z'),
        doNotFake: [
          'hrtime',
          'nextTick',
          'performance',
          'queueMicrotask',
          'requestAnimationFrame',
          'cancelAnimationFrame',
          'requestIdleCallback',
          'cancelIdleCallback',
          'setImmediate',
          'clearImmediate',
          'setInterval',
          'clearInterval',
          'setTimeout',
          'clearTimeout',
        ],
      });
      const tonight = await book(optica.token, {
        branchId: bcnId,
        customerName: 'Noche',
        customerPhone: '6641112222',
        startsAt: '2026-07-02T06:45:00Z',
      }).expect(201);
      await book(optica.token, {
        branchId: bcnId,
        customerName: 'Mañana',
        customerPhone: '6641112223',
        startsAt: '2026-07-02T07:30:00Z',
      }).expect(201);

      const tijuana = await http()
        .get('/api/dashboard')
        .query({ branchId: bcnId })
        .set(bearer(optica.token))
        .expect(200);
      expect(tijuana.body).toMatchObject({
        date: '2026-07-01',
        timezone: 'America/Tijuana',
      });
      expect(tijuana.body.appointments.count).toBe(1);
      expect(tijuana.body.appointments.items[0].id).toBe(tonight.body.id);
      const matriz = await http()
        .get('/api/dashboard')
        .set(bearer(optica.token))
        .expect(200);
      expect(matriz.body).toMatchObject({ date: '2026-07-02', timezone: TZ });

      const todayList = await http()
        .get('/api/appointments')
        .query({ branchId: bcnId, from: '2026-07-01', to: '2026-07-01' })
        .set(bearer(optica.token))
        .expect(200);
      expect(todayList.body.items).toHaveLength(1);
      const tomorrowList = await http()
        .get('/api/appointments')
        .query({ branchId: bcnId, from: '2026-07-02', to: '2026-07-02' })
        .set(bearer(optica.token))
        .expect(200);
      expect(tomorrowList.body.items).toHaveLength(1);

      const slotsToday = await http()
        .get('/api/appointments/availability')
        .query({ branchId: bcnId, date: '2026-07-01' })
        .set(bearer(optica.token))
        .expect(200);
      expect(slotsToday.body.slots).toHaveLength(0);
      const slotsTomorrow = await http()
        .get('/api/appointments/availability')
        .query({ branchId: bcnId, date: '2026-07-02' })
        .set(bearer(optica.token))
        .expect(200);
      expect(slotsTomorrow.body.slots[0]).toMatchObject({
        startsAt: '2026-07-02T16:00:00.000Z',
        time: '09:00',
      });

      const remind = await http()
        .post(`/api/appointments/${tonight.body.id}/remind`)
        .set(bearer(optica.token))
        .expect(200);
      expect(remind.body.body).toContain('a las 23:45');
      expect(
        await app.get(DataSource).getRepository(Appointment).countBy({
          branchId: bcnId,
        }),
      ).toBe(2);
    });
  });

  describe('horario de la sucursal', () => {
    const on = (date: string, hour: number) =>
      zonedInstant(date, hour * 60, TZ).toISOString();
    const setSchedule = (schedule: unknown) =>
      http()
        .patch(`/api/branches/${optica.branchId}`)
        .set(bearer(optica.token))
        .send({ schedule });
    const slotsOf = async (date: string) =>
      (
        await http()
          .get('/api/appointments/availability')
          .query({ date })
          .set(bearer(seller.token))
          .expect(200)
      ).body as { closed: boolean; slots: { time: string }[] };

    it('con horario solo se agenda en sus días y horas, ni forzando', async () => {
      const open = addDays(day, 3);
      const holiday = addDays(day, 4);
      const closedWeekday = addDays(day, 5);
      const weekday = (new Date(`${open}T00:00:00Z`).getUTCDay() + 6) % 7;
      const week = Array.from({ length: 7 }, (_, index) =>
        index === (weekday + 2) % 7
          ? []
          : [
              { from: '15:00', to: '18:00' },
              { from: '09:00', to: '13:00' },
            ],
      );

      await setSchedule({ week: week.slice(1), closedDates: [] }).expect(400);
      await setSchedule({
        week: week.map(() => [{ from: '18:00', to: '09:00' }]),
        closedDates: [],
      }).expect(400);
      await setSchedule({ week: week.map(() => []) }).expect(400);
      await http()
        .patch(`/api/branches/${optica.branchId}`)
        .set(bearer(seller.token))
        .send({ schedule: { week, closedDates: [] } })
        .expect(403);

      const saved = await setSchedule({
        week,
        closedDates: [holiday, holiday],
      }).expect(200);
      expect(saved.body.schedule.week[weekday]).toEqual([
        { from: '09:00', to: '13:00' },
        { from: '15:00', to: '18:00' },
      ]);
      expect(saved.body.schedule.closedDates).toEqual([holiday]);
      expect(saved.body.hours).toContain('09:00–13:00 y 15:00–18:00');

      const openDay = await slotsOf(open);
      const times = openDay.slots.map((slot) => slot.time);
      expect(openDay.closed).toBe(false);
      expect(times[0]).toBe('09:00');
      expect(times).toContain('12:30');
      expect(times).not.toContain('13:00');
      expect(times).not.toContain('14:30');
      expect(times[times.length - 1]).toBe('17:30');
      expect(await slotsOf(holiday)).toMatchObject({ closed: true, slots: [] });
      expect(await slotsOf(closedWeekday)).toMatchObject({
        closed: true,
        slots: [],
      });

      const outside = await book(seller.token, {
        patientId,
        startsAt: on(open, 14),
        force: true,
      }).expect(400);
      expect(outside.body.code).toBe('OUTSIDE_HOURS');
      const closed = await book(seller.token, {
        patientId,
        startsAt: on(holiday, 10),
      }).expect(400);
      expect(closed.body.code).toBe('CLOSED_DAY');
      await book(seller.token, {
        patientId,
        startsAt: on(closedWeekday, 10),
      }).expect(400);
      // No cabe completa antes del cierre del tramo.
      await book(seller.token, {
        patientId,
        startsAt: on(open, 12.5),
        durationMinutes: 60,
      }).expect(400);
      const booked = await book(seller.token, {
        patientId,
        startsAt: on(open, 12.5),
      }).expect(201);

      const moved = await http()
        .patch(`/api/appointments/${booked.body.id}`)
        .set(bearer(seller.token))
        .send({ startsAt: on(open, 20), force: true })
        .expect(400);
      expect(moved.body.code).toBe('OUTSIDE_HOURS');
      await http()
        .patch(`/api/appointments/${booked.body.id}`)
        .set(bearer(seller.token))
        .send({ startsAt: on(open, 15) })
        .expect(200);
    });

    it('sin horario la agenda vuelve a ofrecer de 9:00 a 19:00', async () => {
      const cleared = await setSchedule(null).expect(200);
      expect(cleared.body.schedule).toBeNull();
      const { closed, slots } = await slotsOf(addDays(day, 4));
      expect(closed).toBe(false);
      expect(slots[0].time).toBe('09:00');
      expect(slots[slots.length - 1].time).toBe('18:30');
    });
  });
});
