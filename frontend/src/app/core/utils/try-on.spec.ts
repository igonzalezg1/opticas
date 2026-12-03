import { describe, expect, it } from 'vitest';
import { ProductTryOn } from '../models/catalog';
import {
  estimatedFrameWidthMm,
  parseFrameSize,
  parseFrameWidth,
  tryOnFromParams,
  tryOnIssuesOf,
  tryOnSetup,
  tryOnToParams,
} from './try-on';

const FRONT = '0b0e4a3e-6d1c-4f6e-9a55-2f1c9d3b7a10';
const SIDE = '7c2d9f10-1a2b-4c3d-8e4f-5a6b7c8d9e0f';

const tryOn = (extra: Partial<ProductTryOn> = {}): ProductTryOn => ({
  ready: true,
  front: { id: FRONT, url: `/api/media/${FRONT}`, width: 1100, height: 300, view: 'front', hingeY: null },
  side: null,
  frameWidthMm: null,
  ...extra,
});

describe('probador virtual', () => {
  it('lee el calibre en sus formas comunes', () => {
    expect(parseFrameSize('52-18-140')).toEqual({ lens: 52, bridge: 18, temple: 140 });
    expect(parseFrameSize('52□18 145')).toEqual({ lens: 52, bridge: 18, temple: 145 });
    expect(parseFrameSize('54/16')).toEqual({ lens: 54, bridge: 16, temple: null });
    expect(parseFrameSize('grande')).toBeNull();
    expect(parseFrameSize('140-18-52')).toBeNull();
    expect(estimatedFrameWidthMm('52-18-140')).toBe(136);
  });

  it('usa el ancho capturado, luego el del calibre y al final uno promedio', () => {
    expect(tryOnSetup({ size: '52-18-145', tryOn: tryOn({ frameWidthMm: 142 }) })).toMatchObject({
      frameWidthMm: 142,
      templeLengthMm: 145,
      approximate: false,
    });
    expect(tryOnSetup({ size: '52-18-145', tryOn: tryOn() })?.frameWidthMm).toBe(136);
    expect(tryOnSetup({ size: null, tryOn: tryOn() })).toMatchObject({
      frameWidthMm: 138,
      templeLengthMm: 140,
      approximate: true,
    });
    expect(tryOnSetup({ size: null, tryOn: tryOn({ ready: false }) })).toBeNull();
  });

  it('el enlace del probador va y regresa', () => {
    const setup = tryOnSetup({
      size: '50-20-140',
      tryOn: tryOn({
        side: { id: SIDE, url: `/api/media/${SIDE}`, width: 1100, height: 280, view: 'side', hingeY: 0.42 },
      }),
    })!;
    const params = tryOnToParams(setup, 'Armazón Ray');
    const back = tryOnFromParams((key) => params[key] ?? null);
    expect(back).toEqual({ setup, name: 'Armazón Ray' });
    expect(tryOnFromParams(() => null)).toBeNull();
    expect(
      tryOnFromParams((key) => ({ f: FRONT, s: 'x', w: '9999' })[key] ?? null)?.setup,
    ).toMatchObject({ sideId: null, frameWidthMm: 138 });
  });

  it('saca los motivos de rechazo del error del API', () => {
    expect(tryOnIssuesOf({ issues: [{ code: 'TILTED', message: 'Inclinado' }, { code: 1 }] })).toEqual([
      { code: 'TILTED', message: 'Inclinado' },
    ]);
    expect(tryOnIssuesOf(null)).toEqual([]);
  });

  it('valida el ancho que escribe la óptica', () => {
    expect(parseFrameWidth('')).toBeNull();
    expect(parseFrameWidth(' 138 ')).toBe(138);
    expect(parseFrameWidth('20')).toBeUndefined();
    expect(parseFrameWidth('13.5')).toBeUndefined();
  });
});
