import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Appointment } from '../src/appointments/appointment.entity';
import { addDays, localDate } from '../src/common/dates';
import { Reservation } from '../src/portal/reservation.entity';
import { ReservationsService } from '../src/portal/reservations.service';
import {
  addStaff,
  bearer,
  createTestApp,
  registerCustomer,
  registerOptica,
  repo,
  TestCustomer,
  TestOptica,
  UserRole,
} from './helpers';

interface Slot {
  startsAt: string;
  time: string;
}

describe('Cita para recoger lo apartado (e2e)', () => {
  let app: INestApplication<App>;
  let optica: TestOptica;
  let rival: TestOptica;
  let seller: { token: string };
  let ana: TestCustomer;
  let beto: TestCustomer;
  let tomorrow: string;
  let seq = 0;
  const http = () => request(app.getHttpServer());

  const reserve = async (customer: TestCustomer) => {
    const product = await http()
      .post('/api/products')
      .set(bearer(optica.token))
      .send({
        kind: 'frame',
        name: `Para recoger ${++seq}`,
        price: 1200,
        published: true,
        initialStock: { branchId: optica.branchId, quantity: 5 },
      })
      .expect(201);
    const res = await http()
      .post('/api/portal/reservations')
      .set(customer.headers)
      .send({
        productId: product.body.id,
        branchId: optica.branchId,
        acceptPrivacy: true,
      })
      .expect(201);
    const entity = await repo(app, Reservation).findOneByOrFail({
      code: res.body.code,
    });
    return { code: entity.code, id: entity.id, productId: product.body.id };
  };

  const slotsOf = async (
    customer: TestCustomer,
    code: string,
    date: string,
  ) => {
    const res = await http()
      .get(`/api/portal/reservations/${code}/availability?date=${date}`)
      .set(customer.headers)
      .expect(200);
    return res.body as {
      slots: Slot[];
      timezone: string;
      durationMinutes: number;
    };
  };

  const schedule = (customer: TestCustomer, code: string, startsAt: string) =>
    http()
      .post(`/api/portal/reservations/${code}/appointment`)
      .set(customer.headers)
      .send({ startsAt });

  const pickupsOf = (reservationId: number) =>
    repo(app, Appointment).findBy({ reservationId });

  beforeAll(async () => {
    app = await createTestApp();
    optica = await registerOptica(app, 'Óptica Citas', 'dueno@citas.mx');
    rival = await registerOptica(app, 'Óptica Rival Citas', 'rival@citas.mx');
    seller = await addStaff(app, optica, 'vende@citas.mx', UserRole.Seller);
    await http()
      .patch('/api/optica')
      .set(bearer(optica.token))
      .send({ published: true, maxActiveReservations: 10 })
      .expect(200);
    ana = await registerCustomer(
      app,
      'Ana Citas',
      'ana@citas.mx',
      '3320000001',
    );
    beto = await registerCustomer(
      app,
      'Beto Citas',
      'beto@citas.mx',
      '3320000002',
    );
    tomorrow = addDays(localDate(new Date(), 'America/Mexico_City'), 1);
  });

  afterAll(() => app.close());

  describe('horarios libres', () => {
    it('solo ofrece fechas desde hoy hasta el vencimiento, en la zona de la sucursal', async () => {
      const { code, id } = await reserve(ana);
      const day = await slotsOf(ana, code, tomorrow);
      expect(day).toMatchObject({
        timezone: 'America/Mexico_City',
        durationMinutes: 30,
      });
      expect(day.slots).toHaveLength(20);
      expect(day.slots[0].time).toBe('09:00');
      expect(day.slots[19].time).toBe('18:30');

      const reservation = await repo(app, Reservation).findOneByOrFail({ id });
      const lastDay = localDate(reservation.expiresAt, 'America/Mexico_City');
      expect((await slotsOf(ana, code, lastDay)).slots.length).toBeGreaterThan(
        0,
      );
      for (const outside of [
        addDays(localDate(new Date(), 'America/Mexico_City'), -1),
        addDays(lastDay, 1),
        addDays(lastDay, 30),
      ]) {
        expect((await slotsOf(ana, code, outside)).slots).toEqual([]);
      }
      const bounded = (await slotsOf(ana, code, lastDay)).slots;
      expect(
        bounded.every(
          (slot) => new Date(slot.startsAt) < reservation.expiresAt,
        ),
      ).toBe(true);

      await http()
        .get(`/api/portal/reservations/${code}/availability?date=mañana`)
        .set(ana.headers)
        .expect(400);
      await http()
        .get(`/api/portal/reservations/${code}/availability`)
        .set(ana.headers)
        .expect(400);
    });

    it('es del cliente dueño del apartado', async () => {
      const { code } = await reserve(ana);
      const path = `/api/portal/reservations/${code}/availability?date=${tomorrow}`;
      await http().get(path).set(beto.headers).expect(404);
      await http().get(path).expect(401);
      await http().get(path).set(bearer(seller.token)).expect(403);
    });
  });

  describe('agendar, reagendar y cancelar', () => {
    let code: string;
    let reservationId: number;
    let slots: Slot[];

    beforeAll(async () => {
      ({ code, id: reservationId } = await reserve(ana));
      slots = (await slotsOf(ana, code, tomorrow)).slots;
    });

    it('crea una cita de recoger en la sucursal del apartado', async () => {
      const res = await schedule(ana, code, slots[2].startsAt).expect(201);
      expect(res.body).toMatchObject({ status: 'scheduled' });
      expect(new Date(res.body.startsAt).toISOString()).toBe(
        new Date(slots[2].startsAt).toISOString(),
      );
      expect(
        new Date(res.body.endsAt).getTime() -
          new Date(res.body.startsAt).getTime(),
      ).toBe(30 * 60_000);

      const reservation = await repo(app, Reservation).findOneByOrFail({
        id: reservationId,
      });
      const [appointment] = await pickupsOf(reservationId);
      expect(appointment).toMatchObject({
        id: res.body.id,
        type: 'pickup',
        status: 'scheduled',
        branchId: optica.branchId,
        opticaId: optica.opticaId,
        patientId: reservation.patientId,
        optometristId: null,
      });

      const mine = await http()
        .get(`/api/portal/reservations/${code}`)
        .set(ana.headers)
        .expect(200);
      expect(mine.body.appointment).toMatchObject({
        id: res.body.id,
        status: 'scheduled',
      });
      const detail = await http()
        .get(`/api/reservations/${reservationId}`)
        .set(bearer(seller.token))
        .expect(200);
      expect(detail.body.appointment).toMatchObject({ id: res.body.id });
      const agenda = await http()
        .get(`/api/appointments?from=${tomorrow}&to=${tomorrow}`)
        .set(bearer(seller.token))
        .expect(200);
      expect(agenda.body.items).toEqual([
        expect.objectContaining({
          id: res.body.id,
          reservationId,
          type: 'pickup',
        }),
      ]);
      expect((await slotsOf(ana, code, tomorrow)).slots).toHaveLength(19);
    });

    it('reagendar mueve la misma cita y reinicia el recordatorio', async () => {
      const [before] = await pickupsOf(reservationId);
      await repo(app, Appointment).update(before.id, {
        reminderSentAt: new Date(),
      });
      const res = await schedule(ana, code, slots[6].startsAt).expect(201);
      expect(res.body.id).toBe(before.id);
      const rows = await pickupsOf(reservationId);
      expect(rows).toHaveLength(1);
      expect(rows[0].startsAt.toISOString()).toBe(
        new Date(slots[6].startsAt).toISOString(),
      );
      expect(rows[0].reminderSentAt).toBeNull();
      const day = await slotsOf(ana, code, tomorrow);
      expect(day.slots).toHaveLength(19);
      expect(day.slots.map((slot) => slot.startsAt)).toContain(
        slots[2].startsAt,
      );
    });

    it('no deja chocar con otra cita ni salirse de lo permitido', async () => {
      const other = await reserve(beto);
      const taken = await schedule(beto, other.code, slots[6].startsAt).expect(
        409,
      );
      expect(taken.body.code).toBe('SLOT_TAKEN');
      expect(await pickupsOf(other.id)).toHaveLength(0);

      const past = await schedule(
        ana,
        code,
        new Date(Date.now() - 3_600_000).toISOString(),
      ).expect(400);
      expect(past.body.code).toBe('PAST_DATE');
      const offGrid = await schedule(
        ana,
        code,
        new Date(
          new Date(slots[8].startsAt).getTime() + 7 * 60_000,
        ).toISOString(),
      ).expect(400);
      expect(offGrid.body.code).toBe('INVALID_SLOT');
      await schedule(ana, code, 'mañana a las 10').expect(400);

      await schedule(beto, code, slots[8].startsAt).expect(404);
      await schedule(ana, code, slots[8].startsAt).expect(201);
      await repo(app, Reservation).update(other.id, {
        expiresAt: new Date(Date.now() + 3_600_000),
      });
      const late = await schedule(beto, other.code, slots[10].startsAt).expect(
        400,
      );
      expect(late.body.code).toBe('AFTER_EXPIRATION');
      expect((await slotsOf(beto, other.code, tomorrow)).slots).toEqual([]);
      expect(await pickupsOf(reservationId)).toHaveLength(1);
    });

    it('cancelar la cita la deja cancelada y se puede agendar otra', async () => {
      await http()
        .delete(`/api/portal/reservations/${code}/appointment`)
        .set(beto.headers)
        .expect(404);
      await http()
        .delete(`/api/portal/reservations/${code}/appointment`)
        .set(ana.headers)
        .expect(204);
      const [row] = await pickupsOf(reservationId);
      expect(row.status).toBe('cancelled');
      const mine = await http()
        .get(`/api/portal/reservations/${code}`)
        .set(ana.headers)
        .expect(200);
      expect(mine.body.appointment).toBeNull();
      await http()
        .delete(`/api/portal/reservations/${code}/appointment`)
        .set(ana.headers)
        .expect(404);

      const again = await schedule(ana, code, slots[8].startsAt).expect(201);
      expect(again.body.id).not.toBe(row.id);
      expect(await pickupsOf(reservationId)).toHaveLength(2);
    });

    it('dos peticiones a la vez no dejan dos citas activas', async () => {
      const mine = await reserve(ana);
      const results = await Promise.all([
        schedule(ana, mine.code, slots[12].startsAt),
        schedule(ana, mine.code, slots[13].startsAt),
        schedule(ana, mine.code, slots[14].startsAt),
      ]);
      expect(results.every((res) => res.status === 201)).toBe(true);
      const active = (await pickupsOf(mine.id)).filter(
        (row) => row.status === 'scheduled',
      );
      expect(active).toHaveLength(1);
    });
  });

  describe('lo que pasa con la cita cuando el apartado se resuelve', () => {
    const withAppointment = async (customer: TestCustomer) => {
      const made = await reserve(customer);
      const { slots } = await slotsOf(customer, made.code, tomorrow);
      await schedule(customer, made.code, slots[0].startsAt).expect(201);
      return made;
    };
    const statusOf = async (reservationId: number) =>
      (await pickupsOf(reservationId)).map((row) => row.status);

    it('cancelar el apartado cancela la cita', async () => {
      const made = await withAppointment(ana);
      const { slots } = await slotsOf(ana, made.code, tomorrow);
      await http()
        .post(`/api/portal/reservations/${made.code}/cancel`)
        .set(ana.headers)
        .expect(200);
      expect(await statusOf(made.id)).toEqual(['cancelled']);
      const closed = await schedule(ana, made.code, slots[3].startsAt).expect(
        409,
      );
      expect(closed.body.code).toBe('RESERVATION_CLOSED');
      expect((await slotsOf(ana, made.code, tomorrow)).slots).toEqual([]);
    });

    it('rechazarlo cancela la cita', async () => {
      const made = await withAppointment(beto);
      await http()
        .post(`/api/reservations/${made.id}/reject`)
        .set(bearer(seller.token))
        .send({ reason: 'Ya no hay existencia' })
        .expect(200);
      expect(await statusOf(made.id)).toEqual(['cancelled']);
    });

    it('vencerse cancela la cita', async () => {
      const made = await withAppointment(ana);
      await repo(app, Reservation).update(made.id, {
        expiresAt: new Date(Date.now() - 60_000),
      });
      await app.get(ReservationsService).expireDue();
      expect(await statusOf(made.id)).toEqual(['cancelled']);
    });

    it('venderlo marca la cita como atendida', async () => {
      const made = await withAppointment(beto);
      await http()
        .post('/api/sales')
        .set(bearer(seller.token))
        .send({
          status: 'sale',
          reservationId: made.id,
          items: [{ productId: made.productId, quantity: 1 }],
          payments: [{ method: 'card', amount: 1200 }],
        })
        .expect(201);
      expect(await statusOf(made.id)).toEqual(['done']);
      const row = await repo(app, Reservation).findOneByOrFail({ id: made.id });
      expect(row.status).toBe('fulfilled');
    });

    it('la cita de otro apartado no se toca', async () => {
      const keep = await withAppointment(ana);
      const drop = await withAppointment(beto);
      await http()
        .post(`/api/portal/reservations/${drop.code}/cancel`)
        .set(beto.headers)
        .expect(200);
      expect(await statusOf(keep.id)).toEqual(['scheduled']);
    });

    it('otra óptica no ve la cita en su agenda', async () => {
      const agenda = await http()
        .get(`/api/appointments?from=${tomorrow}&to=${tomorrow}`)
        .set(bearer(rival.token))
        .expect(200);
      expect(agenda.body.items).toEqual([]);
    });
  });
});
