import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { readZip } from '../src/export/zip-reader.fixtures';
import {
  addStaff,
  bearer,
  createTestApp,
  registerOptica,
  TestOptica,
  UserRole,
} from './helpers';

const binary = (
  res: request.Response,
  done: (error: Error | null, body: Buffer) => void,
) => {
  const pieces: Buffer[] = [];
  res.on('data', (piece: Buffer) => pieces.push(piece));
  res.on('end', () => done(null, Buffer.concat(pieces)));
};

describe('Copia de datos (e2e)', () => {
  let app: INestApplication<App>;
  let optica: TestOptica;
  let other: TestOptica;
  let seller: { token: string; id: number };
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    optica = await registerOptica(app, 'Óptica Copia', 'dueno@copia.mx');
    other = await registerOptica(app, 'Óptica Vecina', 'dueno@vecina.mx');
    seller = await addStaff(app, optica, 'vende@copia.mx', UserRole.Seller);
    await http()
      .post('/api/patients')
      .set(bearer(optica.token))
      .send({
        firstName: 'Paciente',
        lastName: 'De La Copia',
        consent: {
          text: 'Recibí y leí el aviso de privacidad de la óptica. Otorgo mi consentimiento expreso para que trate mis datos personales, incluidos los de mi salud visual.',
          signature: 'M10 20 L30 40 L50 20',
          signatureWidth: 320,
          signatureHeight: 180,
        },
      })
      .expect(201);
    await http()
      .post('/api/patients')
      .set(bearer(other.token))
      .send({ firstName: 'Ajeno', lastName: 'Secreto' })
      .expect(201);
  });

  afterAll(() => app.close());

  it('solo el dueño puede pedir la copia', async () => {
    await http().post('/api/export').expect(401);
    await http().post('/api/export').set(bearer(seller.token)).expect(403);
  });

  it('rechaza la descarga sin boleto o con uno alterado', async () => {
    await http().get('/api/export/download').expect(403);
    const { body } = await http()
      .post('/api/export')
      .set(bearer(optica.token))
      .expect(201);
    await http()
      .get('/api/export/download')
      .query({ ticket: `${body.ticket}x` })
      .expect(403);
  });

  it('entrega un ZIP con los datos de la óptica y nada de las demás', async () => {
    const { body } = await http()
      .post('/api/export')
      .set(bearer(optica.token))
      .expect(201);
    expect(body.expiresIn).toBeGreaterThan(0);
    const res = await http()
      .get('/api/export/download')
      .query({ ticket: body.ticket })
      .buffer()
      .parse(binary)
      .expect(200);
    expect(res.headers['content-type']).toBe('application/zip');
    expect(res.headers['content-disposition']).toContain(
      `nitido-${optica.slug}-`,
    );
    const zip = res.body as Buffer;
    expect(zip.subarray(0, 2).toString('latin1')).toBe('PK');
    const files = readZip(zip);
    expect([...files.keys()]).toEqual(
      expect.arrayContaining(['LEEME.txt', 'pacientes.csv', 'firmas/1.svg']),
    );
    const patients = files.get('pacientes.csv')?.toString('utf8') ?? '';
    expect(patients).toContain('De La Copia');
    expect(patients).not.toContain('Secreto');
    const staff = files.get('personal.csv')?.toString('utf8') ?? '';
    expect(staff).toContain('dueno@copia.mx');
    expect(staff).not.toContain('dueno@vecina.mx');
    expect(staff).not.toContain('passwordHash');
    expect(files.get('firmas/1.svg')?.toString('utf8')).toContain(
      'M10 20 L30 40 L50 20',
    );
  });
});
