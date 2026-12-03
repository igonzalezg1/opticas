import { ProductKind, ProductTryOn, TryOnPhotoIssue } from '../models/catalog';

/** Lo único que se puede probar con la cámara. */
export const TRY_ON_KINDS: ProductKind[] = ['frame', 'sunglasses'];

export const DEFAULT_FRAME_WIDTH_MM = 138;
export const DEFAULT_TEMPLE_MM = 140;
export const MIN_FRAME_WIDTH_MM = 90;
export const MAX_FRAME_WIDTH_MM = 180;
/** Lo que suman los dos aros y las bisagras al ancho de los lentes más el puente. */
const RIMS_AND_HINGES_MM = 14;

export interface FrameSize {
  lens: number;
  bridge: number;
  temple: number | null;
}

/** Lee el calibre grabado en la varilla: `52-18-140`, `52□18 140`, `52/18`… */
export function parseFrameSize(size: string | null | undefined): FrameSize | null {
  const numbers = (size ?? '').match(/\d{2,3}/g)?.map(Number) ?? [];
  const [lens, bridge, temple] = numbers;
  if (!lens || !bridge) return null;
  if (lens < 36 || lens > 70 || bridge < 10 || bridge > 28) return null;
  return {
    lens,
    bridge,
    temple: temple && temple >= 110 && temple <= 160 ? temple : null,
  };
}

/** Ancho total del frente que sale del calibre; `null` si el calibre no se entiende. */
export function estimatedFrameWidthMm(size: string | null | undefined): number | null {
  const parsed = parseFrameSize(size);
  return parsed ? parsed.lens * 2 + parsed.bridge + RIMS_AND_HINGES_MM : null;
}

export interface TryOnSetup {
  frontId: string;
  sideId: string | null;
  hingeY: number;
  frameWidthMm: number;
  templeLengthMm: number;
  /** El ancho no se capturó ni salió del calibre: es el de un armazón promedio. */
  approximate: boolean;
}

/** Lo que el probador necesita de un producto; `null` si no se puede probar. */
export function tryOnSetup(product: {
  size: string | null;
  tryOn: ProductTryOn;
}): TryOnSetup | null {
  const { tryOn } = product;
  if (!tryOn.ready || !tryOn.front) return null;
  const estimated = estimatedFrameWidthMm(product.size);
  return {
    frontId: tryOn.front.id,
    sideId: tryOn.side?.id ?? null,
    hingeY: tryOn.side?.hingeY ?? 0.5,
    frameWidthMm: tryOn.frameWidthMm ?? estimated ?? DEFAULT_FRAME_WIDTH_MM,
    templeLengthMm: parseFrameSize(product.size)?.temple ?? DEFAULT_TEMPLE_MM,
    approximate: tryOn.frameWidthMm === null && estimated === null,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Parámetros de la página `/probador`, que también abre la app. */
export function tryOnToParams(setup: TryOnSetup, name: string): Record<string, string> {
  const params: Record<string, string> = {
    f: setup.frontId,
    w: String(setup.frameWidthMm),
    t: String(setup.templeLengthMm),
    n: name,
  };
  if (setup.sideId) {
    params['s'] = setup.sideId;
    params['hy'] = String(setup.hingeY);
  }
  return params;
}

export function tryOnFromParams(
  get: (key: string) => string | null,
): { setup: TryOnSetup; name: string } | null {
  const frontId = get('f') ?? '';
  if (!UUID.test(frontId)) return null;
  const sideId = get('s');
  const within = (raw: string | null, min: number, max: number, fallback: number) => {
    const value = Number(raw);
    return raw !== null && Number.isFinite(value) && value >= min && value <= max
      ? value
      : fallback;
  };
  return {
    setup: {
      frontId,
      sideId: sideId && UUID.test(sideId) ? sideId : null,
      hingeY: within(get('hy'), 0, 1, 0.5),
      frameWidthMm: within(
        get('w'),
        MIN_FRAME_WIDTH_MM,
        MAX_FRAME_WIDTH_MM,
        DEFAULT_FRAME_WIDTH_MM,
      ),
      templeLengthMm: within(get('t'), 110, 160, DEFAULT_TEMPLE_MM),
      approximate: false,
    },
    name: (get('n') ?? '').slice(0, 160),
  };
}

/** Los motivos de rechazo que vienen en el cuerpo de un error `TRY_ON_PHOTO_REJECTED`. */
export function tryOnIssuesOf(body: unknown): TryOnPhotoIssue[] {
  const issues = (body as { issues?: unknown } | null)?.issues;
  if (!Array.isArray(issues)) return [];
  return issues.filter(
    (issue): issue is TryOnPhotoIssue =>
      typeof issue?.code === 'string' && typeof issue?.message === 'string',
  );
}

/** Texto del ancho capturado a mano; `undefined` si no es un número válido. */
export function parseFrameWidth(raw: string): number | null | undefined {
  const text = raw.trim();
  if (text === '') return null;
  const value = Number(text);
  return Number.isInteger(value) && value >= MIN_FRAME_WIDTH_MM && value <= MAX_FRAME_WIDTH_MM
    ? value
    : undefined;
}
