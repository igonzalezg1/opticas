import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { frontPhoto, sidePhoto } from '../src/media/try-on-photo.fixtures';
import { bearer, createTestApp, registerOptica, TestOptica } from './helpers';

describe('Probador virtual (e2e)', () => {
  jest.setTimeout(60_000);

  let app: INestApplication<App>;
  let optica: TestOptica;
  let rival: TestOptica;
  const http = () => request(app.getHttpServer());

  const upload = async (
    who: TestOptica,
    photo: Buffer,
    view: 'front' | 'side',
  ) =>
    http()
      .post('/api/media/try-on')
      .set(bearer(who.token))
      .send({ data: photo.toString('base64'), view });

  beforeAll(async () => {
    app = await createTestApp();
    optica = await registerOptica(app, 'Óptica Espejo', 'espejo@probador.mx');
    rival = await registerOptica(app, 'Óptica Ajena', 'ajena@probador.mx');
    await http()
      .patch('/api/optica')
      .set(bearer(optica.token))
      .send({ published: true, whatsapp: '3312345678' })
      .expect(200);
  });

  afterAll(() => app.close());

  it('rechaza la foto que no sirve y dice por qué', async () => {
    const res = await upload(
      optica,
      await frontPhoto({ degrees: 12 }),
      'front',
    );
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      code: 'TRY_ON_PHOTO_REJECTED',
      issues: [{ code: 'TILTED' }],
    });
    expect(res.body.issues[0].message).toContain('inclinado');

    await http()
      .post('/api/media/try-on')
      .set(bearer(optica.token))
      .send({ data: (await frontPhoto()).toString('base64'), view: 'arriba' })
      .expect(400);
    await http()
      .post('/api/media/try-on')
      .send({ data: (await frontPhoto()).toString('base64'), view: 'front' })
      .expect(401);
  });

  it('el producto con foto de frente se puede probar y sale en el portal', async () => {
    const front = await upload(optica, await frontPhoto(), 'front');
    const side = await upload(optica, await sidePhoto(true), 'side');
    expect(front.status).toBe(201);
    expect(side.status).toBe(201);
    expect(front.body).toMatchObject({ view: 'front', hingeY: null });
    expect(side.body.hingeY).toBeCloseTo(0.5, 1);

    const cutout = await http()
      .get(front.body.url as string)
      .expect(200);
    expect(cutout.headers['content-type']).toBe('image/webp');

    const created = await http()
      .post('/api/products')
      .set(bearer(optica.token))
      .send({
        kind: 'frame',
        name: 'Armazón con probador',
        price: 1500,
        size: '52-18-140',
        published: true,
        tryOnFrontImageId: front.body.id,
        tryOnSideImageId: side.body.id,
        frameWidthMm: 138,
      })
      .expect(201);
    expect(created.body.tryOn).toMatchObject({
      ready: true,
      front: { id: front.body.id, view: 'front' },
      side: { id: side.body.id, view: 'side' },
      frameWidthMm: 138,
    });

    const plain = await http()
      .post('/api/products')
      .set(bearer(optica.token))
      .send({
        kind: 'frame',
        name: 'Sin probador',
        price: 900,
        published: true,
      })
      .expect(201);
    expect(plain.body.tryOn).toEqual({
      ready: false,
      front: null,
      side: null,
      frameWidthMm: null,
    });

    const { body: shown } = await http()
      .get(`/api/public/products/${created.body.id}`)
      .expect(200);
    expect(shown.tryOn.ready).toBe(true);
    expect(shown.tryOn.front.url).toBe(front.body.url);

    const { body: all } = await http().get('/api/public/products').expect(200);
    expect(all.total).toBe(2);
    const { body: only } = await http()
      .get('/api/public/products?tryOn=true')
      .expect(200);
    expect((only.items as { id: number }[]).map((item) => item.id)).toEqual([
      created.body.id,
    ]);

    const { body: cleared } = await http()
      .patch(`/api/products/${created.body.id}`)
      .set(bearer(optica.token))
      .send({ tryOnFrontImageId: null, frameWidthMm: null })
      .expect(200);
    expect(cleared.tryOn).toMatchObject({
      ready: false,
      front: null,
      side: { id: side.body.id },
      frameWidthMm: null,
    });
  });

  it('no acepta recortes ajenos, de otra vista ni fotos sin validar', async () => {
    const front = await upload(optica, await frontPhoto(), 'front');
    const foreign = await upload(rival, await frontPhoto(), 'front');
    const gallery = await http()
      .post('/api/media')
      .set(bearer(optica.token))
      .send({ data: (await frontPhoto()).toString('base64') })
      .expect(201);
    const product = (body: object) =>
      http()
        .post('/api/products')
        .set(bearer(optica.token))
        .send({ kind: 'frame', name: 'Prueba', price: 1, ...body });

    await product({ tryOnFrontImageId: foreign.body.id }).expect(400);
    await product({ tryOnSideImageId: front.body.id }).expect(400);
    await product({ tryOnFrontImageId: gallery.body.id }).expect(400);
    await product({ frameWidthMm: 20 }).expect(400);

    const lens = await product({
      kind: 'accessory',
      tryOnFrontImageId: front.body.id,
    }).expect(201);
    expect(lens.body.tryOn.ready).toBe(false);
  });
});
