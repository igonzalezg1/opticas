import sharp from 'sharp';
import { prepareTryOnPhoto, TryOnPhotoError } from './try-on-photo';
import type { TryOnIssue, TryOnView } from './try-on-photo';
import { frontPhoto, sidePhoto } from './try-on-photo.fixtures';

async function issuesOf(
  photo: Promise<Buffer> | Buffer,
  view: TryOnView = 'front',
): Promise<TryOnIssue[]> {
  try {
    await prepareTryOnPhoto(await photo, view);
    return [];
  } catch (error) {
    if (error instanceof TryOnPhotoError) return error.issues;
    throw error;
  }
}

async function alphaAt(data: Buffer, x: number, y: number): Promise<number> {
  const { data: raw, info } = await sharp(data)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const column = Math.round(x * (info.width - 1));
  const row = Math.round(y * (info.height - 1));
  return raw[(row * info.width + column) * 4 + 3];
}

describe('prepareTryOnPhoto', () => {
  jest.setTimeout(30_000);

  it('recorta el frente y deja transparentes el fondo y los lentes', async () => {
    const cutout = await prepareTryOnPhoto(await frontPhoto(), 'front');
    expect(cutout.meta).toEqual({ view: 'front' });
    expect(cutout.width / cutout.height).toBeGreaterThan(3);
    expect(await alphaAt(cutout.data, 0.25, 0.5)).toBe(0);
    expect(await alphaAt(cutout.data, 0.5, 0.9)).toBe(0);
    expect(await alphaAt(cutout.data, 0.25, 0.04)).toBe(255);
  });

  it('endereza una inclinación ligera y rechaza una marcada', async () => {
    const straight = await prepareTryOnPhoto(await frontPhoto(), 'front');
    const leveled = await prepareTryOnPhoto(
      await frontPhoto({ degrees: 4 }),
      'front',
    );
    const ratio = (cutout: { width: number; height: number }) =>
      cutout.width / cutout.height;
    expect(Math.abs(ratio(leveled) - ratio(straight))).toBeLessThan(0.15);
    expect(await issuesOf(frontPhoto({ degrees: 12 }))).toEqual(['TILTED']);
  });

  it('acepta un armazón claro sobre fondo de color liso', async () => {
    expect(
      await issuesOf(frontPhoto({ background: '#c9ccd1', frame: '#fafafa' })),
    ).toEqual([]);
  });

  it('explica por qué no sirve una foto', async () => {
    expect(await issuesOf(Buffer.from('no es una imagen'))).toEqual([
      'UNREADABLE',
    ]);
    expect(
      await issuesOf(frontPhoto({ width: 640, height: 400, scale: 0.4 })),
    ).toEqual(['TOO_SMALL']);
    expect(await issuesOf(frontPhoto({ scale: 0.4 }))).toEqual(['TOO_FAR']);
    expect(await issuesOf(frontPhoto({ scale: 1.4 }))).toEqual(['CUT_OFF']);
    expect(await issuesOf(frontPhoto({ frame: '#f6f6f6' }))).toEqual([
      'LOW_CONTRAST',
    ]);
    expect(
      await issuesOf(
        sharp(await frontPhoto())
          .blur(9)
          .jpeg()
          .toBuffer(),
      ),
    ).toEqual(['BLURRY']);
  });

  it('rechaza un fondo con textura', async () => {
    const texture = await sharp({
      create: {
        width: 1600,
        height: 1000,
        channels: 3,
        background: '#b08050',
        noise: { type: 'gaussian', mean: 128, sigma: 60 },
      },
    })
      .jpeg()
      .toBuffer();
    expect(await issuesOf(texture)).toEqual(['BACKGROUND']);
  });

  it('no confunde el frente con el perfil', async () => {
    expect(await issuesOf(sidePhoto(), 'front')).toEqual(['NOT_FRONTAL']);
    expect(await issuesOf(frontPhoto(), 'side')).toEqual(['NOT_SIDE']);
  });

  it('deja el perfil con el frente a la izquierda, venga como venga', async () => {
    const left = await prepareTryOnPhoto(await sidePhoto(), 'side');
    const right = await prepareTryOnPhoto(await sidePhoto(true), 'side');
    for (const cutout of [left, right]) {
      expect(cutout.meta.view).toBe('side');
      expect(cutout.meta.hingeY).toBeCloseTo(0.5, 1);
      expect(await alphaAt(cutout.data, 0.01, 0.9)).toBe(255);
      expect(await alphaAt(cutout.data, 0.99, 0.1)).toBe(0);
    }
  });
});
