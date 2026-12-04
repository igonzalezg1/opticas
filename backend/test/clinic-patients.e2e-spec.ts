import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { addMonths, localDate } from '../src/common/dates';
import { LabOrder } from '../src/lab/lab-order.entity';
import { Product } from '../src/inventory/product.entity';
import { Patient } from '../src/patients/patient.entity';
import { Reservation } from '../src/portal/reservation.entity';
import { Sale } from '../src/sales/sale.entity';
import {
  addStaff,
  bearer,
  createTestApp,
  registerOptica,
  repo,
  TestOptica,
  UserRole,
} from './helpers';

const rx = (overrides: Record<string, unknown> = {}) => ({
  od: { sphere: -1.5, cylinder: -0.5, axis: 90 },
  os: { sphere: -1.25, cylinder: null, axis: null, add: 1.5 },
  pdFar: 62,
  ...overrides,
});

describe('Pacientes y exámenes (e2e)', () => {
  let app: INestApplication<App>;
  let optica: TestOptica;
  let other: TestOptica;
  let optometrist: { token: string; id: number };
  let optometrist2: { token: string; id: number };
  let seller: { token: string; id: number };
  let patientId: number;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    optica = await registerOptica(app, 'Óptica Clínica', 'dueno@clinica.mx');
    other = await registerOptica(app, 'Óptica Ajena', 'dueno@ajena.mx');
    optometrist = await addStaff(
      app,
      optica,
      'opto@clinica.mx',
      UserRole.Optometrist,
    );
    optometrist2 = await addStaff(
      app,
      optica,
      'opto2@clinica.mx',
      UserRole.Optometrist,
    );
    seller = await addStaff(app, optica, 'vende@clinica.mx', UserRole.Seller);
  });

  afterAll(() => app.close());

  describe('pacientes', () => {
    it('crea un paciente con el teléfono normalizado y el aviso de privacidad', async () => {
      const res = await http()
        .post('/api/patients')
        .set(bearer(seller.token))
        .send({
          firstName: 'José',
          lastName: 'Núñez Pérez',
          phone: '(33) 1234-5678',
          birthDate: '1990-05-17',
          history: { diabetes: true, screenHours: 8 },
          fiscal: {
            rfc: 'NUPJ900517AB1',
            legalName: 'José Núñez Pérez',
            taxRegime: '612',
            cfdiUse: 'D01',
            postalCode: '44100',
          },
          acceptPrivacy: true,
        })
        .expect(201);
      patientId = res.body.id;
      expect(res.body).toMatchObject({
        phone: '3312345678',
        fullName: 'José Núñez Pérez',
        isProspect: false,
        history: { diabetes: true, screenHours: 8 },
      });
      expect(res.body.privacyAcceptedAt).not.toBeNull();
      expect(res.body.age).toBeGreaterThanOrEqual(30);
    });

    it('guarda la firma del aviso de privacidad y la devuelve', async () => {
      const consent = {
        text: 'Recibí y leí el aviso de privacidad de la óptica. Otorgo mi consentimiento expreso para que trate mis datos personales, incluidos los de mi salud visual.',
        signature: 'M10 20 L30 40 L50 20',
        signatureWidth: 320,
        signatureHeight: 180,
        signedBy: ' María Pérez ',
      };
      await http()
        .get(`/api/patients/${patientId}/consent`)
        .set(bearer(seller.token))
        .expect(200)
        .expect((res) => expect(res.body).toEqual({}));
      await http()
        .patch(`/api/patients/${patientId}`)
        .set(bearer(seller.token))
        .send({ consent: { ...consent, signature: '<script>' } })
        .expect(400);
      const res = await http()
        .patch(`/api/patients/${patientId}`)
        .set(bearer(seller.token))
        .send({ consent })
        .expect(200);
      expect(res.body.privacySignedAt).not.toBeNull();
      const saved = await http()
        .get(`/api/patients/${patientId}/consent`)
        .set(bearer(seller.token))
        .expect(200);
      expect(saved.body).toMatchObject({
        text: consent.text,
        signature: consent.signature,
        signatureWidth: 320,
        signatureHeight: 180,
        signedBy: 'María Pérez',
      });
    });

    it('rechaza teléfonos inválidos y propiedades desconocidas', async () => {
      await http()
        .post('/api/patients')
        .set(bearer(seller.token))
        .send({ firstName: 'Ana', phone: '12345' })
        .expect(400);
      await http()
        .post('/api/patients')
        .set(bearer(seller.token))
        .send({ firstName: 'Ana', history: { inventada: true } })
        .expect(400);
    });

    it('avisa del teléfono repetido salvo que se permita', async () => {
      const taken = await http()
        .post('/api/patients')
        .set(bearer(seller.token))
        .send({ firstName: 'Otro', phone: '3312345678' })
        .expect(409);
      expect(taken.body).toMatchObject({
        code: 'PHONE_TAKEN',
        patientId,
      });
      await http()
        .post('/api/patients')
        .set(bearer(seller.token))
        .send({
          firstName: 'Hermano',
          phone: '3312345678',
          allowDuplicate: true,
        })
        .expect(201);
      await http()
        .post('/api/patients')
        .set(bearer(other.token))
        .send({ firstName: 'En otra óptica', phone: '3312345678' })
        .expect(201);
    });

    it('busca sin acentos ni mayúsculas, por teléfono y filtra prospectos', async () => {
      await repo(app, Patient).save({
        opticaId: optica.opticaId,
        branchId: optica.branchId,
        firstName: 'Lucía',
        lastName: 'Prospecto',
        phone: '3399990000',
        isProspect: true,
        source: 'portal',
      });
      const byName = await http()
        .get('/api/patients')
        .query({ q: 'JOSE nunez' })
        .set(bearer(seller.token))
        .expect(200);
      expect((byName.body.items as { id: number }[]).map((p) => p.id)).toEqual([
        patientId,
      ]);
      const byPhone = await http()
        .get('/api/patients')
        .query({ q: '1234-56' })
        .set(bearer(seller.token))
        .expect(200);
      expect(byPhone.body.total).toBeGreaterThanOrEqual(1);
      const prospects = await http()
        .get('/api/patients')
        .query({ prospects: 'true' })
        .set(bearer(seller.token))
        .expect(200);
      expect(prospects.body.items).toHaveLength(1);
      expect(prospects.body.items[0].firstName).toBe('Lucía');
      const patients = await http()
        .get('/api/patients')
        .query({ prospects: 'false', limit: 2 })
        .set(bearer(seller.token))
        .expect(200);
      expect(patients.body.items).toHaveLength(2);
      expect(patients.body.total).toBe(2);
    });

    it('edita y permite cambiar el teléfono solo si queda libre', async () => {
      const res = await http()
        .patch(`/api/patients/${patientId}`)
        .set(bearer(seller.token))
        .send({ occupation: 'Contador', history: { glaucoma: false } })
        .expect(200);
      expect(res.body.occupation).toBe('Contador');
      expect(res.body.history).toMatchObject({
        diabetes: true,
        glaucoma: false,
      });
      await http()
        .patch(`/api/patients/${patientId}`)
        .set(bearer(seller.token))
        .send({ phone: '3399990000' })
        .expect(409);
    });

    it('no deja ver ni tocar pacientes de otra óptica', async () => {
      await http()
        .get(`/api/patients/${patientId}`)
        .set(bearer(other.token))
        .expect(404);
      await http()
        .patch(`/api/patients/${patientId}`)
        .set(bearer(other.token))
        .send({ occupation: 'x' })
        .expect(404);
      await http()
        .get(`/api/patients/${patientId}/timeline`)
        .set(bearer(other.token))
        .expect(404);
      await http()
        .get(`/api/patients/${patientId}/exams`)
        .set(bearer(other.token))
        .expect(404);
      await http()
        .delete(`/api/patients/${patientId}`)
        .set(bearer(other.token))
        .expect(404);
    });
  });

  describe('exámenes', () => {
    let prospectId: number;
    let examId: number;

    beforeAll(async () => {
      const prospect = await repo(app, Patient).findOneByOrFail({
        opticaId: optica.opticaId,
        phone: '3399990000',
      });
      prospectId = prospect.id;
    });

    it('un vendedor no crea exámenes', async () => {
      await http()
        .post('/api/exams')
        .set(bearer(seller.token))
        .send({ patientId, prescription: rx() })
        .expect(403);
    });

    it('valida la receta', async () => {
      const post = (prescription: unknown) =>
        http()
          .post('/api/exams')
          .set(bearer(optometrist.token))
          .send({ patientId, prescription });
      const missingAxis = await post(
        rx({ od: { sphere: -1, cylinder: -0.75 } }),
      ).expect(400);
      expect(missingAxis.body.code).toBe('INVALID_PRESCRIPTION');
      await post(rx({ od: { sphere: -1.1 } })).expect(400);
      await post(rx({ od: { sphere: 31 } })).expect(400);
      await post(rx({ od: { sphere: -1, cylinder: -0.5, axis: 181 } })).expect(
        400,
      );
      await post(rx({ od: { sphere: -1, cylinder: -0.5, axis: 90.5 } })).expect(
        400,
      );
      await post(rx({ os: { sphere: 1, add: 4.5 } })).expect(400);
      await post(rx({ os: { sphere: 1, add: 0 } })).expect(400);
      await post(rx({ pdFar: 90 })).expect(400);
      await post(rx({ pdNear: 10 })).expect(400);
    });

    it('al hacerle un examen el prospecto deja de serlo y se agenda su revisión anual', async () => {
      const res = await http()
        .post('/api/exams')
        .set(bearer(optometrist.token))
        .send({
          patientId: prospectId,
          reason: 'Visión borrosa',
          prescription: rx(),
          iopRight: 14,
          iopLeft: 15.5,
          acuity: { odCorrected: '20/20' },
        })
        .expect(201);
      examId = res.body.id;
      const today = localDate(new Date(), 'America/Mexico_City');
      expect(res.body).toMatchObject({
        patientId: prospectId,
        optometrist: { id: optometrist.id },
        iopRight: 14,
        iopLeft: 15.5,
      });
      expect(res.body.nextExamOn).toBe(addMonths(today, 12));
      expect(res.body.prescription.od).toMatchObject({
        sphere: -1.5,
        cylinder: -0.5,
        axis: 90,
      });

      const patient = await repo(app, Patient).findOneByOrFail({
        id: prospectId,
      });
      expect(patient.isProspect).toBe(false);

      const followUps = await http()
        .get('/api/follow-ups')
        .query({ patientId: prospectId, due: 'all' })
        .set(bearer(seller.token))
        .expect(200);
      expect(followUps.body.items).toHaveLength(1);
      expect(followUps.body.items[0]).toMatchObject({
        type: 'annual_exam',
        status: 'pending',
        dueOn: addMonths(today, 12),
        refType: 'exam',
        refId: examId,
      });
    });

    it('el dueño registra el examen a nombre de otro optometrista; los demás no', async () => {
      const asOwner = await http()
        .post('/api/exams')
        .set(bearer(optica.token))
        .send({
          patientId,
          optometristId: optometrist2.id,
          prescription: rx(),
          nextExamOn: '2030-01-15',
        })
        .expect(201);
      expect(asOwner.body.optometrist.id).toBe(optometrist2.id);
      expect(asOwner.body.nextExamOn).toBe('2030-01-15');
      await http()
        .post('/api/exams')
        .set(bearer(optometrist.token))
        .send({
          patientId,
          optometristId: optometrist2.id,
          prescription: rx(),
        })
        .expect(403);
      await http()
        .post('/api/exams')
        .set(bearer(optica.token))
        .send({ patientId, optometristId: seller.id, prescription: rx() })
        .expect(400);
    });

    it('un nuevo examen cierra la revisión anual anterior', async () => {
      await http()
        .post('/api/exams')
        .set(bearer(optometrist.token))
        .send({ patientId: prospectId, prescription: rx() })
        .expect(201);
      const pending = await http()
        .get('/api/follow-ups')
        .query({ patientId: prospectId, due: 'all' })
        .set(bearer(seller.token))
        .expect(200);
      expect(pending.body.items).toHaveLength(1);
      expect(pending.body.items[0].refId).not.toBe(examId);
    });

    it('lista, consulta y edita; mover la siguiente revisión mueve su seguimiento', async () => {
      const list = await http()
        .get(`/api/patients/${prospectId}/exams`)
        .set(bearer(seller.token))
        .expect(200);
      expect(list.body).toHaveLength(2);
      const [newest, older] = list.body as { id: number }[];
      expect(newest.id).toBeGreaterThan(older.id);
      await http()
        .get(`/api/exams/${examId}`)
        .set(bearer(seller.token))
        .expect(200);
      await http()
        .get(`/api/exams/${examId}`)
        .set(bearer(other.token))
        .expect(404);
      await http()
        .patch(`/api/exams/${examId}`)
        .set(bearer(seller.token))
        .send({ diagnosis: 'Miopía' })
        .expect(403);

      const latest = list.body[0] as { id: number };
      const patched = await http()
        .patch(`/api/exams/${latest.id}`)
        .set(bearer(optometrist.token))
        .send({ nextExamOn: '2031-03-01', diagnosis: 'Miopía leve' })
        .expect(200);
      expect(patched.body).toMatchObject({
        nextExamOn: '2031-03-01',
        diagnosis: 'Miopía leve',
      });
      const followUps = await http()
        .get('/api/follow-ups')
        .query({ patientId: prospectId, due: 'upcoming' })
        .set(bearer(seller.token))
        .expect(200);
      expect(followUps.body.items).toHaveLength(1);
      expect(followUps.body.items[0]).toMatchObject({
        dueOn: '2031-03-01',
        refId: latest.id,
      });
      await http()
        .patch(`/api/exams/${latest.id}`)
        .set(bearer(optometrist.token))
        .send({ prescription: rx({ od: { sphere: 2, cylinder: -1 } }) })
        .expect(400);
    });

    it('arma la receta para imprimir', async () => {
      await http()
        .patch('/api/optica')
        .set(bearer(optica.token))
        .send({ phone: '3300001111' })
        .expect(200);
      const res = await http()
        .get(`/api/exams/${examId}/print`)
        .set(bearer(seller.token))
        .expect(200);
      expect(res.body).toMatchObject({
        optica: { name: 'Óptica Clínica', phone: '3300001111', logo: null },
        branch: { name: 'Matriz', city: 'Guadalajara' },
        patient: { fullName: 'Lucía Prospecto' },
        optometrist: { name: 'Personal optometrist' },
      });
      expect(res.body.prescription.os.add).toBe(1.5);
    });
  });

  describe('ficha y línea del tiempo', () => {
    it('resume saldo, ventas, apartados y último examen', async () => {
      const branchId = optica.branchId;
      const sale = await repo(app, Sale).save({
        opticaId: optica.opticaId,
        branchId,
        folio: 'V-000001',
        patientId,
        sellerId: optica.userId,
        status: 'open',
        total: 1000,
        paid: 400,
      });
      await repo(app, Sale).save({
        opticaId: optica.opticaId,
        branchId,
        folio: 'C-000001',
        patientId,
        sellerId: optica.userId,
        status: 'quote',
        total: 5000,
        paid: 0,
      });
      await repo(app, LabOrder).save({
        opticaId: optica.opticaId,
        branchId,
        folio: 'L-000001',
        saleId: sale.id,
        patientId,
        status: 'in_lab',
        prescription: rx() as never,
      });
      const product = await repo(app, Product).save({
        opticaId: optica.opticaId,
        kind: 'frame',
        name: 'Armazón Aviador',
        price: 900,
      });
      await repo(app, Reservation).save({
        opticaId: optica.opticaId,
        branchId,
        productId: product.id,
        code: 'AP-CLINIC',
        price: 900,
        customerName: 'José Núñez',
        customerPhone: '3312345678',
        status: 'pending',
        expiresAt: new Date(Date.now() + 86_400_000),
        privacyAcceptedAt: new Date(),
        patientId,
      });
      await http()
        .post('/api/follow-ups')
        .set(bearer(seller.token))
        .send({ patientId, dueOn: '2031-01-01', note: 'Llamar' })
        .expect(201);

      const detail = await http()
        .get(`/api/patients/${patientId}`)
        .set(bearer(seller.token))
        .expect(200);
      expect(detail.body.summary).toMatchObject({
        pendingBalance: 600,
        salesCount: 1,
        pendingFollowUps: 2,
        activeReservations: 1,
        nextAppointment: null,
      });
      expect(detail.body.summary.lastExam.prescription.od.sphere).toBe(-1.5);
      expect(detail.body.summary.age).toBeGreaterThanOrEqual(30);

      const timeline = await http()
        .get(`/api/patients/${patientId}/timeline`)
        .set(bearer(seller.token))
        .expect(200);
      const items = timeline.body as {
        type: string;
        title: string;
        at: string;
        detail: string;
      }[];
      expect(items.map((item) => item.type).sort()).toEqual([
        'exam',
        'lab_order',
        'reservation',
        'sale',
        'sale',
      ]);
      const times = items.map((item) => Date.parse(item.at));
      expect(times).toEqual([...times].sort((a, b) => b - a));
      expect(
        items.find((item) => item.title === 'Venta V-000001')?.detail,
      ).toContain('Con saldo');
    });
  });

  describe('baja', () => {
    it('solo el dueño da de baja y el paciente deja de aparecer', async () => {
      await http()
        .delete(`/api/patients/${patientId}`)
        .set(bearer(seller.token))
        .expect(403);
      await http()
        .delete(`/api/patients/${patientId}`)
        .set(bearer(optica.token))
        .expect(204);
      await http()
        .get(`/api/patients/${patientId}`)
        .set(bearer(optica.token))
        .expect(404);
      const list = await http()
        .get('/api/patients')
        .query({ q: 'nunez' })
        .set(bearer(optica.token))
        .expect(200);
      expect(list.body.items).toHaveLength(0);
      const pending = await http()
        .get('/api/follow-ups')
        .query({ due: 'all' })
        .set(bearer(optica.token))
        .expect(200);
      expect(
        (pending.body.items as { patient: { id: number } }[]).filter(
          (item) => item.patient.id === patientId,
        ),
      ).toHaveLength(0);
    });
  });
});
