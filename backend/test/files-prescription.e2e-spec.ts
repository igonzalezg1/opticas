import { INestApplication } from '@nestjs/common';
import { generateKeyPairSync } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import type { App } from 'supertest/types';
import { StoredFile } from '../src/files/stored-file.entity';
import { FilesService } from '../src/files/files.service';
import { Patient } from '../src/patients/patient.entity';
import {
  addStaff,
  bearer,
  createTestApp,
  registerCustomer,
  registerOptica,
  repo,
  TestCustomer,
  TestOptica,
  TINY_PDF_BASE64,
  TINY_PNG_BASE64,
  uploadTestFile,
  UserRole,
} from './helpers';

const rx = {
  od: { sphere: -1.5, cylinder: -0.5, axis: 90, add: null },
  os: { sphere: -1.25, cylinder: null, axis: null, add: null },
};

describe('Archivos y receta firmada (e2e)', () => {
  let app: INestApplication<App>;
  let optica: TestOptica;
  let rival: TestOptica;
  let seller: { token: string; id: number };
  let optometrist: { token: string; id: number };
  let customer: TestCustomer;
  let patient: Patient;
  let frameId: number;
  const http = () => request(app.getHttpServer());
  const as = (token: string) => bearer(token);

  const upload = (token: string, name: string, data: string) =>
    http().post('/api/files').set(as(token)).send({ name, data });

  const sell = (body: object) =>
    http()
      .post('/api/sales')
      .set(as(seller.token))
      .send({
        patientId: patient.id,
        items: [{ productId: frameId, quantity: 1 }],
        ...body,
      });

  beforeAll(async () => {
    app = await createTestApp();
    optica = await registerOptica(app, 'Óptica Recetas', 'dueno@recetas.mx');
    rival = await registerOptica(
      app,
      'Óptica Rival Recetas',
      'rival@recetas.mx',
    );
    await http()
      .post('/api/billing/subscribe')
      .set(as(optica.token))
      .send({ plan: 'optica', interval: 'month', tokenId: 'tok_test_4242' })
      .expect(200);
    seller = await addStaff(app, optica, 'vende@recetas.mx', UserRole.Seller);
    optometrist = await addStaff(
      app,
      optica,
      'opto@recetas.mx',
      UserRole.Optometrist,
    );
    customer = await registerCustomer(
      app,
      'Cliente Recetas',
      'cliente@recetas.mx',
      '3350000001',
    );
    const frame = await http()
      .post('/api/products')
      .set(as(optica.token))
      .send({
        kind: 'frame',
        name: 'Armazón receta',
        price: 1000,
        initialStock: { branchId: optica.branchId, quantity: 50 },
      })
      .expect(201);
    frameId = frame.body.id as number;
    patient = await repo(app, Patient).save(
      repo(app, Patient).create({
        opticaId: optica.opticaId,
        branchId: optica.branchId,
        firstName: 'Paola',
        lastName: 'Receta',
        phone: '3312345670',
        isProspect: true,
      }),
    );
  });

  afterAll(() => app.close());

  describe('archivos', () => {
    it('guarda un PDF y una imagen válidos y los lee el personal de su óptica', async () => {
      const pdf = await upload(
        seller.token,
        '../../receta firmada.pdf',
        `data:application/pdf;base64,${TINY_PDF_BASE64}`,
      ).expect(201);
      expect(pdf.body).toMatchObject({
        name: 'receta firmada.pdf',
        mime: 'application/pdf',
      });
      expect(pdf.body.size).toBeGreaterThan(0);

      const png = await upload(
        optica.token,
        'foto.png',
        TINY_PNG_BASE64,
      ).expect(201);
      expect(png.body.mime).toBe('image/png');

      const jpeg = await sharp({
        create: { width: 20, height: 10, channels: 3, background: '#fff' },
      })
        .jpeg()
        .toBuffer();
      const saved = await upload(
        optometrist.token,
        'foto.jpg',
        jpeg.toString('base64'),
      ).expect(201);
      expect(saved.body.mime).toBe('image/jpeg');

      const webp = await sharp(jpeg).webp().toBuffer();
      await upload(seller.token, 'foto.webp', webp.toString('base64')).expect(
        201,
      );

      const read = await http()
        .get(`/api/files/${pdf.body.id}`)
        .set(as(optometrist.token))
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(read.headers['content-type']).toContain('application/pdf');
      expect(read.headers['content-disposition']).toMatch(/^inline;/);
      expect(read.headers['content-disposition']).toContain('receta');
      expect(read.headers['cache-control']).toBe('private, no-store');
      expect((read.body as Buffer).toString('base64')).toBe(TINY_PDF_BASE64);
    });

    it('la respuesta binaria sale tal cual aunque la petición llegue cifrada', async () => {
      const id = await uploadTestFile(
        app,
        optica.token,
        'cifrada.pdf',
        TINY_PDF_BASE64,
      );
      const clientKey = generateKeyPairSync('x25519')
        .publicKey.export({ format: 'der', type: 'spki' })
        .subarray(-32)
        .toString('base64url');
      const read = await http()
        .get(`/api/files/${id}`)
        .set(as(optica.token))
        .set('X-Payload-Key', clientKey)
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(read.headers['content-type']).toContain('application/pdf');
      expect((read.body as Buffer).toString('base64')).toBe(TINY_PDF_BASE64);

      const missing = await http()
        .get('/api/files/6f1c6b0e-8f0a-4f27-9d54-0f3a8a5f9f00')
        .set(as(optica.token))
        .set('X-Payload-Key', clientKey)
        .expect(404);
      expect(typeof missing.body._p).toBe('string');
    });

    it('rechaza lo que no es PDF o imagen aunque la extensión diga otra cosa', async () => {
      const text = Buffer.from('esto no es un pdf').toString('base64');
      const fake = await upload(seller.token, 'receta.pdf', text).expect(400);
      expect(fake.body.code).toBe('FILE_TYPE_NOT_ALLOWED');
      const script = Buffer.from('<script>alert(1)</script>').toString(
        'base64',
      );
      await upload(seller.token, 'receta.png', script).expect(400);
      await upload(seller.token, 'vacio.pdf', 'AAAAAAAA').expect(400);
      await http()
        .post('/api/files')
        .set(as(seller.token))
        .send({ name: 'x.pdf' })
        .expect(400);
    });

    it('rechaza archivos de más de 10 MB', async () => {
      const big = Buffer.concat([
        Buffer.from('%PDF-1.4\n'),
        Buffer.alloc(10 * 1024 * 1024),
      ]).toString('base64');
      const res = await upload(seller.token, 'grande.pdf', big).expect(400);
      expect(res.body.code).toBe('FILE_TOO_LARGE');
    });

    it('reduce las imágenes grandes a 2400 px y respeta la rotación', async () => {
      const large = await sharp({
        create: { width: 3200, height: 1600, channels: 3, background: '#888' },
      })
        .png()
        .toBuffer();
      const saved = await upload(
        seller.token,
        'grande.png',
        large.toString('base64'),
      ).expect(201);
      const { data } = await app.get(FilesService).read(
        {
          id: optica.userId,
          email: '',
          role: UserRole.Owner,
          opticaId: optica.opticaId,
          branchId: null,
        },
        saved.body.id as string,
      );
      const meta = await sharp(data).metadata();
      expect(meta.width).toBe(2400);
      expect(meta.height).toBe(1200);
    });

    it('solo lo lee el personal de la misma óptica', async () => {
      const id = await uploadTestFile(app, optica.token);
      await http().get(`/api/files/${id}`).set(as(rival.token)).expect(404);
      await http().get(`/api/files/${id}`).expect(401);
      await http().get(`/api/files/${id}`).set(customer.headers).expect(403);
      await http()
        .get('/api/files/no-es-uuid')
        .set(as(optica.token))
        .expect(400);
      await http()
        .get('/api/files/6f1c6b0e-8f0a-4f27-9d54-0f3a8a5f9f00')
        .set(as(optica.token))
        .expect(404);
      await http()
        .post('/api/files')
        .set(customer.headers)
        .send({ name: 'a.png', data: TINY_PNG_BASE64 })
        .expect(403);
      await http()
        .post('/api/files')
        .send({ name: 'a.png', data: TINY_PNG_BASE64 })
        .expect(401);
    });

    it('borra los que llevan más de 24 h sin ligarse a una venta', async () => {
      const orphan = await uploadTestFile(app, optica.token);
      const linked = await uploadTestFile(app, optica.token);
      const fresh = await uploadTestFile(app, optica.token);
      const sale = await sell({
        status: 'quote',
        prescription: rx,
        prescriptionFileId: linked,
      }).expect(201);
      const old = new Date(Date.now() - 25 * 3_600_000);
      await repo(app, StoredFile).update([orphan, linked], { createdAt: old });
      await app.get(FilesService).purgeOrphans();
      expect(await repo(app, StoredFile).existsBy({ id: orphan })).toBe(false);
      expect(await repo(app, StoredFile).existsBy({ id: linked })).toBe(true);
      expect(await repo(app, StoredFile).existsBy({ id: fresh })).toBe(true);
      expect(sale.body.prescriptionFile.id).toBe(linked);
    });
  });

  describe('receta firmada en la venta', () => {
    it('una venta con receta a mano sin archivo se rechaza', async () => {
      const res = await sell({ status: 'sale', prescription: rx }).expect(400);
      expect(res.body.code).toBe('PRESCRIPTION_FILE_REQUIRED');
      expect(res.body.message).toContain('receta firmada');
    });

    it('con archivo pasa y el detalle de la venta lo trae', async () => {
      const fileId = await uploadTestFile(app, seller.token, 'firmada.png');
      const sale = await sell({
        status: 'sale',
        prescription: rx,
        prescriptionFileId: fileId,
      }).expect(201);
      expect(sale.body.prescriptionFile).toEqual({
        id: fileId,
        name: 'firmada.png',
        mime: 'image/png',
        size: expect.any(Number),
        url: `/api/files/${fileId}`,
      });
      const detail = await http()
        .get(`/api/sales/${sale.body.id}`)
        .set(as(optica.token))
        .expect(200);
      expect(detail.body.prescriptionFile.url).toBe(`/api/files/${fileId}`);
    });

    it('el archivo debe ser de la óptica', async () => {
      const foreign = await uploadTestFile(app, rival.token);
      const res = await sell({
        status: 'sale',
        prescription: rx,
        prescriptionFileId: foreign,
      }).expect(400);
      expect(res.body.code).toBe('FILE_NOT_FOUND');
      await sell({
        status: 'quote',
        prescriptionFileId: '6f1c6b0e-8f0a-4f27-9d54-0f3a8a5f9f00',
      }).expect(400);
      await sell({ status: 'quote', prescriptionFileId: 'no-uuid' }).expect(
        400,
      );
    });

    it('con el examen de la óptica no se exige archivo, pero se puede adjuntar', async () => {
      const exam = await http()
        .post('/api/exams')
        .set(as(optometrist.token))
        .send({
          patientId: patient.id,
          reason: 'Revisión',
          prescription: { ...rx, pdFar: 62 },
        })
        .expect(201);
      const without = await sell({
        status: 'sale',
        examId: exam.body.id,
      }).expect(201);
      expect(without.body.prescriptionFile).toBeNull();
      const fileId = await uploadTestFile(app, seller.token);
      const withFile = await sell({
        status: 'sale',
        examId: exam.body.id,
        prescriptionFileId: fileId,
      }).expect(201);
      expect(withFile.body.prescriptionFile.id).toBe(fileId);
    });

    it('una venta sin receta no necesita archivo', async () => {
      const res = await sell({ status: 'sale' }).expect(201);
      expect(res.body.prescriptionFile).toBeNull();
    });

    it('una cotización se guarda sin archivo pero no se convierte sin él', async () => {
      const quote = await sell({ status: 'quote', prescription: rx }).expect(
        201,
      );
      expect(quote.body.prescriptionFile).toBeNull();
      const blocked = await http()
        .post(`/api/sales/${quote.body.id}/convert`)
        .set(as(seller.token))
        .send({})
        .expect(400);
      expect(blocked.body.code).toBe('PRESCRIPTION_FILE_REQUIRED');

      const fileId = await uploadTestFile(app, seller.token);
      const patched = await http()
        .patch(`/api/sales/${quote.body.id}`)
        .set(as(seller.token))
        .send({ prescriptionFileId: fileId })
        .expect(200);
      expect(patched.body.prescriptionFile.id).toBe(fileId);
      const converted = await http()
        .post(`/api/sales/${quote.body.id}/convert`)
        .set(as(seller.token))
        .send({})
        .expect(201);
      expect(converted.body).toMatchObject({ status: 'open' });
      expect(converted.body.prescriptionFile.id).toBe(fileId);
    });

    it('al convertir se puede mandar el archivo en la misma petición', async () => {
      const quote = await sell({ status: 'quote', prescription: rx }).expect(
        201,
      );
      const fileId = await uploadTestFile(app, seller.token);
      const converted = await http()
        .post(`/api/sales/${quote.body.id}/convert`)
        .set(as(seller.token))
        .send({ prescriptionFileId: fileId })
        .expect(201);
      expect(converted.body.prescriptionFile.id).toBe(fileId);
    });

    it('al convertir con orden de laboratorio también pide el archivo', async () => {
      const quote = await sell({ status: 'quote', prescription: rx }).expect(
        201,
      );
      const res = await http()
        .post(`/api/sales/${quote.body.id}/convert`)
        .set(as(seller.token))
        .send({ labOrder: {} })
        .expect(400);
      expect(res.body.code).toBe('PRESCRIPTION_FILE_REQUIRED');
    });

    it('la orden de laboratorio trae la receta firmada de su venta', async () => {
      const fileId = await uploadTestFile(app, seller.token, 'para-lab.png');
      const sale = await sell({
        status: 'sale',
        prescription: rx,
        prescriptionFileId: fileId,
        labOrder: {},
      }).expect(201);
      const order = await http()
        .get(`/api/lab-orders/${sale.body.labOrders[0].id}`)
        .set(as(optica.token))
        .expect(200);
      expect(order.body.prescriptionFile).toMatchObject({
        id: fileId,
        name: 'para-lab.png',
        url: `/api/files/${fileId}`,
      });
    });

    it('una orden manual sobre una venta con receta a mano sin archivo se rechaza hasta adjuntarlo', async () => {
      const exam = await http()
        .post('/api/exams')
        .set(as(optometrist.token))
        .send({ patientId: patient.id, prescription: { ...rx, pdFar: 62 } })
        .expect(201);
      const legacy = await sell({
        status: 'sale',
        examId: exam.body.id,
      }).expect(201);
      await repo(app, Patient).manager.query(
        `UPDATE sales SET "examId" = NULL, prescription = $1 WHERE id = $2`,
        [JSON.stringify(rx), legacy.body.id],
      );
      const res = await http()
        .post('/api/lab-orders')
        .set(as(seller.token))
        .send({ saleId: legacy.body.id })
        .expect(400);
      expect(res.body.code).toBe('PRESCRIPTION_FILE_REQUIRED');

      const fileId = await uploadTestFile(app, seller.token);
      await http()
        .patch(`/api/sales/${legacy.body.id}`)
        .set(as(seller.token))
        .send({ prescriptionFileId: fileId })
        .expect(200);
      await http()
        .patch(`/api/sales/${legacy.body.id}`)
        .set(as(seller.token))
        .send({ prescriptionFileId: null })
        .expect(400);
      await http()
        .post('/api/lab-orders')
        .set(as(seller.token))
        .send({ saleId: legacy.body.id })
        .expect(201);
    });
  });
});
