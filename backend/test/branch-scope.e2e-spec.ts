import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { StockService } from '../src/inventory/stock.service';
import { Product } from '../src/inventory/product.entity';
import {
  addStaff,
  bearer,
  createTestApp,
  PASSWORD,
  registerOptica,
  repo,
  TestOptica,
  UserRole,
} from './helpers';
import { SIMULATED_CODE } from '../src/common/simulated';

const rx = {
  od: { sphere: -1.5, cylinder: -0.5, axis: 90 },
  os: { sphere: -1.25, cylinder: null, axis: null },
  pdFar: 62,
};

const tomorrow = () => new Date(Date.now() + 86_400_000);

describe('Personal de una sola sucursal (e2e)', () => {
  let app: INestApplication<App>;
  let owner: TestOptica;
  let rival: TestOptica;
  let branchB: number;
  let sellerA: { token: string; id: number };
  let sellerB: { token: string; id: number };
  let optoA: { token: string; id: number };
  let optoB: { token: string; id: number };
  let patientA: number;
  let productId: number;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    owner = await registerOptica(app, 'Óptica Dos Sedes', 'dueno@sedes.mx');
    rival = await registerOptica(app, 'Óptica Rival', 'dueno@rival.mx');
    const created = await http()
      .post('/api/branches')
      .set(bearer(owner.token))
      .send({ name: 'Norte', state: 'JAL', city: 'Zapopan' })
      .expect(201);
    branchB = created.body.id;
    await http()
      .post('/api/billing/subscribe')
      .set(bearer(owner.token))
      .send({ plan: 'red', interval: 'month', tokenId: 'tok_test_4242' })
      .expect(200);
    sellerA = await addStaff(app, owner, 'va@sedes.mx', UserRole.Seller);
    sellerB = await addStaff(
      app,
      owner,
      'vb@sedes.mx',
      UserRole.Seller,
      branchB,
    );
    optoA = await addStaff(app, owner, 'oa@sedes.mx', UserRole.Optometrist);
    optoB = await addStaff(
      app,
      owner,
      'ob@sedes.mx',
      UserRole.Optometrist,
      branchB,
    );
    const product = await repo(app, Product).save(
      repo(app, Product).create({
        opticaId: owner.opticaId,
        kind: 'frame',
        name: 'Armazón Sedes',
        price: 1000,
        tracksStock: true,
      }),
    );
    productId = product.id;
    const stock = app.get(StockService);
    for (const [branchId, quantity] of [
      [owner.branchId, 5],
      [branchB, 3],
    ]) {
      await stock.transaction((manager) =>
        stock.add(manager, {
          opticaId: owner.opticaId,
          branchId,
          productId,
          quantity,
        }),
      );
    }
    const patient = await http()
      .post('/api/patients')
      .set(bearer(sellerA.token))
      .send({ firstName: 'Paciente de A', phone: '3311112222' })
      .expect(201);
    patientA = patient.body.id;
  });

  afterAll(() => app.close());

  describe('registro con el código', () => {
    let code: string;

    beforeAll(async () => {
      const info = await http()
        .get('/api/optica')
        .set(bearer(owner.token))
        .expect(200);
      code = info.body.joinCode;
    });

    const join = (body: Record<string, unknown>) =>
      http()
        .post('/api/auth/register')
        .send({
          mode: 'join_optica',
          name: 'Nueva Vendedora',
          email: 'nueva@sedes.mx',
          password: PASSWORD,
          opticaCode: code,
          acceptTerms: true,
          ...body,
        });

    it('join-info da el nombre de la óptica y solo sus sucursales activas', async () => {
      const hidden = await http()
        .post('/api/branches')
        .set(bearer(owner.token))
        .send({ name: 'Cerrada', state: 'JAL', city: 'Tlaquepaque' })
        .expect(201);
      await http()
        .patch(`/api/branches/${hidden.body.id}`)
        .set(bearer(owner.token))
        .send({ active: false })
        .expect(200);
      const res = await http()
        .get('/api/auth/join-info')
        .query({ code: code.toLowerCase().replace('-', '') })
        .expect(200);
      expect(res.body.optica).toEqual({ name: 'Óptica Dos Sedes' });
      expect(
        (res.body.branches as { id: number }[]).map((item) => item.id),
      ).toEqual([owner.branchId, branchB]);
      expect(res.body.branches[1]).toMatchObject({
        name: 'Norte',
        city: 'Zapopan',
        state: 'JAL',
      });
      await http()
        .get('/api/auth/join-info')
        .query({ code: 'ZZZZ-ZZZZ' })
        .expect(404);
    });

    it('sin sucursal, con una de otra óptica o desactivada no se registra', async () => {
      await join({}).expect(400);
      const inactive = await http()
        .get('/api/branches')
        .set(bearer(owner.token))
        .expect(200);
      const closed = (inactive.body as { id: number; active: boolean }[]).find(
        (item) => !item.active,
      );
      await join({ branchId: rival.branchId }).expect(400);
      await join({ branchId: closed?.id }).expect(400);
    });

    it('queda en la sucursal que eligió, pendiente, y solo ve la suya al entrar', async () => {
      await join({ branchId: branchB }).expect(201);
      await http()
        .post('/api/auth/verify-email')
        .send({ email: 'nueva@sedes.mx', code: SIMULATED_CODE })
        .expect(200)
        .expect({ pendingApproval: true });
      const staff = await http()
        .get('/api/optica/staff')
        .set(bearer(owner.token))
        .expect(200);
      const pending = (
        staff.body as { id: number; email: string; branchId: number | null }[]
      ).find((item) => item.email === 'nueva@sedes.mx');
      expect(pending).toMatchObject({ branchId: branchB });
      await http()
        .post(`/api/optica/staff/${pending?.id}/approve`)
        .set(bearer(owner.token))
        .expect(200);
      const login = await http()
        .post('/api/auth/login')
        .send({ email: 'nueva@sedes.mx', password: PASSWORD })
        .expect(200);
      expect(login.body.user.branchId).toBe(branchB);
      const branches = await http()
        .get('/api/branches')
        .set(bearer(login.body.accessToken))
        .expect(200);
      expect(branches.body).toHaveLength(1);
      expect(branches.body[0].id).toBe(branchB);
    });
  });

  describe('altas y cambios del personal', () => {
    const invite = (body: Record<string, unknown>) =>
      http()
        .post('/api/optica/staff')
        .set(bearer(owner.token))
        .send({ name: 'Persona Nueva', email: 'p@sedes.mx', ...body });

    it('quien no es dueño necesita sucursal; el dueño queda sin ella', async () => {
      await invite({ role: 'seller' }).expect(400);
      await invite({ role: 'seller', branchId: null }).expect(400);
      await invite({ role: 'seller', branchId: rival.branchId }).expect(400);
      const seller = await invite({
        role: 'cashier',
        branchId: branchB,
      }).expect(201);
      expect(seller.body.branchId).toBe(branchB);
      const boss = await http()
        .post('/api/optica/staff')
        .set(bearer(owner.token))
        .send({
          name: 'Otro Dueño',
          email: 'dueno2@sedes.mx',
          role: 'owner',
          branchId: branchB,
        })
        .expect(201);
      expect(boss.body.branchId).toBeNull();

      const patch = (id: number, body: Record<string, unknown>) =>
        http()
          .patch(`/api/optica/staff/${id}`)
          .set(bearer(owner.token))
          .send(body);
      await patch(seller.body.id, { branchId: null }).expect(400);
      const promoted = await patch(seller.body.id, { role: 'owner' }).expect(
        200,
      );
      expect(promoted.body).toMatchObject({ role: 'owner', branchId: null });
      await patch(seller.body.id, { role: 'lab' }).expect(400);
      const demoted = await patch(seller.body.id, {
        role: 'lab',
        branchId: owner.branchId,
      }).expect(200);
      expect(demoted.body).toMatchObject({
        role: 'lab',
        branchId: owner.branchId,
      });
    });

    it('la lista de nombres trae a su sucursal y al dueño, no a las demás', async () => {
      const names = async (token: string) =>
        (
          (
            await http()
              .get('/api/staff-options')
              .set(bearer(token))
              .expect(200)
          ).body as { id: number }[]
        ).map((item) => item.id);
      const seenByB = await names(sellerB.token);
      expect(seenByB).toEqual(
        expect.arrayContaining([sellerB.id, optoB.id, owner.userId]),
      );
      expect(seenByB).not.toContain(sellerA.id);
      expect(seenByB).not.toContain(optoA.id);
      expect(await names(owner.token)).toEqual(
        expect.arrayContaining([sellerA.id, sellerB.id]),
      );
    });
  });

  describe('aislamiento entre sucursales', () => {
    it('pacientes: la sucursal B no los lista ni los abre; el dueño ve ambas', async () => {
      const own = await http()
        .post('/api/patients')
        .set(bearer(sellerB.token))
        .send({ firstName: 'Paciente de B', phone: '3322223333' })
        .expect(201);
      const listB = await http()
        .get('/api/patients')
        .set(bearer(sellerB.token))
        .expect(200);
      expect(
        (listB.body.items as { id: number }[]).map((item) => item.id),
      ).toEqual([own.body.id]);
      for (const path of [
        `/api/patients/${patientA}`,
        `/api/patients/${patientA}/timeline`,
        `/api/patients/${patientA}/exams`,
      ]) {
        await http().get(path).set(bearer(sellerB.token)).expect(404);
      }
      await http()
        .patch(`/api/patients/${patientA}`)
        .set(bearer(sellerB.token))
        .send({ firstName: 'Intruso' })
        .expect(404);
      await http()
        .delete(`/api/patients/${patientA}`)
        .set(bearer(sellerB.token))
        .expect(403);
      const listOwner = await http()
        .get('/api/patients')
        .set(bearer(owner.token))
        .expect(200);
      expect(
        (listOwner.body.items as { id: number }[]).map((item) => item.id),
      ).toEqual(expect.arrayContaining([patientA, own.body.id]));
      await http()
        .get(`/api/patients/${patientA}`)
        .set(bearer(owner.token))
        .expect(200);
    });

    it('el mismo teléfono se puede registrar en otra sucursal sin revelar al paciente de la primera', async () => {
      const res = await http()
        .post('/api/patients')
        .set(bearer(sellerB.token))
        .send({ firstName: 'Mismo Teléfono', phone: '3311112222' })
        .expect(201);
      expect(res.body.id).not.toBe(patientA);
      await http()
        .post('/api/patients')
        .set(bearer(sellerA.token))
        .send({ firstName: 'Repetido', phone: '3311112222' })
        .expect(409);
    });

    it('ventas, exámenes y seguimientos de A no se ven ni se tocan desde B', async () => {
      const sale = await http()
        .post('/api/sales')
        .set(bearer(sellerA.token))
        .send({
          status: 'quote',
          patientId: patientA,
          items: [{ productId, quantity: 1 }],
        })
        .expect(201);
      await http()
        .get(`/api/sales/${sale.body.id}`)
        .set(bearer(sellerB.token))
        .expect(404);
      await http()
        .patch(`/api/sales/${sale.body.id}`)
        .set(bearer(sellerB.token))
        .send({ notes: 'No es mía' })
        .expect(404);
      await http()
        .post('/api/sales')
        .set(bearer(sellerB.token))
        .send({
          status: 'quote',
          patientId: patientA,
          items: [{ productId, quantity: 1 }],
        })
        .expect(404);
      const listB = await http()
        .get('/api/sales')
        .set(bearer(sellerB.token))
        .expect(200);
      expect(listB.body.total).toBe(0);
      const listOwner = await http()
        .get('/api/sales')
        .set(bearer(owner.token))
        .expect(200);
      expect(listOwner.body.total).toBe(1);

      const exam = await http()
        .post('/api/exams')
        .set(bearer(optoA.token))
        .send({ patientId: patientA, prescription: rx })
        .expect(201);
      await http()
        .post('/api/exams')
        .set(bearer(optoB.token))
        .send({ patientId: patientA, prescription: rx })
        .expect(404);
      for (const path of [
        `/api/exams/${exam.body.id}`,
        `/api/exams/${exam.body.id}/print`,
      ]) {
        await http().get(path).set(bearer(optoB.token)).expect(404);
        await http().get(path).set(bearer(owner.token)).expect(200);
      }
      await http()
        .patch(`/api/exams/${exam.body.id}`)
        .set(bearer(optoB.token))
        .send({ notes: 'No es mío' })
        .expect(404);

      const followUp = await http()
        .post('/api/follow-ups')
        .set(bearer(sellerA.token))
        .send({
          patientId: patientA,
          dueOn: tomorrow().toISOString().slice(0, 10),
          note: 'Llamar',
        })
        .expect(201);
      await http()
        .post('/api/follow-ups')
        .set(bearer(sellerB.token))
        .send({
          patientId: patientA,
          dueOn: tomorrow().toISOString().slice(0, 10),
          note: 'Ajeno',
        })
        .expect(404);
      await http()
        .post(`/api/follow-ups/${followUp.body.id}/done`)
        .set(bearer(sellerB.token))
        .send({})
        .expect(404);
      const followUpsB = await http()
        .get('/api/follow-ups')
        .query({ due: 'all', status: 'all' })
        .set(bearer(sellerB.token))
        .expect(200);
      expect(followUpsB.body.total).toBe(0);
    });

    it('citas: B no abre ni cambia las de A y no agenda a un paciente de A', async () => {
      const startsAt = new Date(tomorrow().setHours(15, 0, 0, 0)).toISOString();
      const appointment = await http()
        .post('/api/appointments')
        .set(bearer(sellerA.token))
        .send({ patientId: patientA, startsAt })
        .expect(201);
      await http()
        .post('/api/appointments')
        .set(bearer(sellerB.token))
        .send({ patientId: patientA, startsAt })
        .expect(404);
      await http()
        .patch(`/api/appointments/${appointment.body.id}`)
        .set(bearer(sellerB.token))
        .send({ notes: 'Ajena' })
        .expect(404);
      await http()
        .post(`/api/appointments/${appointment.body.id}/status`)
        .set(bearer(sellerB.token))
        .send({ status: 'cancelled' })
        .expect(404);
      await http()
        .post(`/api/appointments/${appointment.body.id}/remind`)
        .set(bearer(sellerB.token))
        .expect(404);
      await http()
        .get('/api/appointments')
        .query({ branchId: owner.branchId })
        .set(bearer(sellerB.token))
        .expect(400);
      const day = startsAt.slice(0, 10);
      const own = await http()
        .get('/api/appointments')
        .query({ from: day, to: day })
        .set(bearer(sellerB.token))
        .expect(200);
      expect(own.body.items).toEqual([]);
      const all = await http()
        .get('/api/appointments')
        .query({ from: day, to: day, branchId: owner.branchId })
        .set(bearer(owner.token))
        .expect(200);
      expect(all.body.items).toHaveLength(1);
    });

    it('archivos: B no lee los que subió A', async () => {
      const upload = await http()
        .post('/api/files')
        .set(bearer(sellerA.token))
        .send({
          name: 'receta.pdf',
          data: Buffer.from('%PDF-1.4\n%%EOF').toString('base64'),
        })
        .expect(201);
      await http()
        .get(`/api/files/${upload.body.id}`)
        .set(bearer(sellerA.token))
        .expect(200);
      await http()
        .get(`/api/files/${upload.body.id}`)
        .set(bearer(owner.token))
        .expect(200);
      await http()
        .get(`/api/files/${upload.body.id}`)
        .set(bearer(sellerB.token))
        .expect(404);

      const attached = await http()
        .post('/api/sales')
        .set(bearer(sellerB.token))
        .send({
          status: 'quote',
          items: [{ productId, quantity: 1 }],
          prescriptionFileId: upload.body.id,
        })
        .expect(400);
      expect(attached.body.code).toBe('FILE_NOT_FOUND');
      await http()
        .get(`/api/files/${upload.body.id}`)
        .set(bearer(sellerB.token))
        .expect(404);
    });

    it('inventario: cada sucursal ve solo sus existencias y los traspasos son del dueño', async () => {
      const detail = (token: string) =>
        http().get(`/api/products/${productId}`).set(bearer(token)).expect(200);
      const seenByA = (await detail(sellerA.token)).body;
      expect(seenByA.totalQuantity).toBe(5);
      expect(seenByA.branches).toHaveLength(1);
      const seenByB = (await detail(sellerB.token)).body;
      expect(seenByB.totalQuantity).toBe(3);
      expect(seenByB.branches).toHaveLength(1);
      expect(seenByB.branches[0].branchId).toBe(branchB);
      const seenByOwner = (await detail(owner.token)).body;
      expect(seenByOwner.totalQuantity).toBe(8);
      expect(seenByOwner.branches.length).toBeGreaterThanOrEqual(2);
      await http()
        .post('/api/inventory/transfers')
        .set(bearer(sellerB.token))
        .send({
          productId,
          fromBranchId: branchB,
          toBranchId: owner.branchId,
          quantity: 1,
        })
        .expect(403);
      await http()
        .get('/api/inventory/movements')
        .query({ branchId: owner.branchId })
        .set(bearer(sellerB.token))
        .expect(400);
      await http()
        .post('/api/inventory/transfers')
        .set(bearer(owner.token))
        .send({
          productId,
          fromBranchId: owner.branchId,
          toBranchId: branchB,
          quantity: 1,
        })
        .expect(201);
    });

    it('contactos del portal: cada sucursal ve los suyos', async () => {
      await http()
        .patch('/api/optica')
        .set(bearer(owner.token))
        .send({ published: true })
        .expect(200);
      await http()
        .post('/api/public/leads')
        .send({
          opticaSlug: owner.slug,
          branchId: owner.branchId,
          name: 'Luis Contacto',
          phone: '3399887766',
          acceptPrivacy: true,
        })
        .expect(201);
      const seenByB = await http()
        .get('/api/leads')
        .set(bearer(sellerB.token))
        .expect(200);
      expect(seenByB.body.total).toBe(0);
      const seenByA = await http()
        .get('/api/leads')
        .set(bearer(sellerA.token))
        .expect(200);
      expect(seenByA.body.total).toBe(1);
    });

    it('el plan y los cobros del plan son solo del dueño', async () => {
      await http().get('/api/billing').set(bearer(sellerA.token)).expect(403);
      await http().get('/api/billing').set(bearer(owner.token)).expect(200);
      await http()
        .get('/api/optica/staff')
        .set(bearer(sellerA.token))
        .expect(403);
      await http()
        .post('/api/branches')
        .set(bearer(sellerA.token))
        .send({ name: 'Mía' })
        .expect(403);
    });
  });
});
