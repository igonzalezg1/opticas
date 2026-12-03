import sharp from 'sharp';

export const TRY_ON_VIEWS = ['front', 'side'] as const;
/** De frente (lo que se ve puesto) o de perfil (la varilla). */
export type TryOnView = (typeof TRY_ON_VIEWS)[number];

export const TRY_ON_ISSUES = [
  'UNREADABLE',
  'TOO_SMALL',
  'BACKGROUND',
  'LOW_CONTRAST',
  'CUT_OFF',
  'TOO_FAR',
  'TILTED',
  'NOT_FRONTAL',
  'NOT_SIDE',
  'BLURRY',
] as const;
export type TryOnIssue = (typeof TRY_ON_ISSUES)[number];

export const TRY_ON_ISSUE_MESSAGES: Record<TryOnIssue, string> = {
  UNREADABLE: 'No pudimos leer esa imagen.',
  TOO_SMALL:
    'La foto es muy pequeña: necesita al menos 1000 px en su lado más largo.',
  BACKGROUND:
    'El fondo no es liso. Toma la foto sobre una superficie de un solo color, sin textura ni objetos.',
  LOW_CONTRAST:
    'El armazón no se distingue del fondo. Usa un fondo que contraste con el color del armazón.',
  CUT_OFF:
    'El armazón sale cortado. Debe verse completo, con margen en las cuatro orillas.',
  TOO_FAR:
    'El armazón se ve muy pequeño. Acércate hasta que ocupe casi todo el ancho de la foto.',
  TILTED: 'El armazón está inclinado. Ponlo derecho, paralelo al borde.',
  NOT_FRONTAL:
    'El armazón no está de frente. Tómalo justo de frente, con las varillas abiertas hacia atrás.',
  NOT_SIDE:
    'Esta foto no es de perfil. Tómala de lado, con la varilla a lo largo de la foto.',
  BLURRY:
    'La foto salió borrosa. Apoya el teléfono y enfoca el armazón antes de tomarla.',
};

export class TryOnPhotoError extends Error {
  constructor(readonly issues: TryOnIssue[]) {
    super(TRY_ON_ISSUE_MESSAGES[issues[0]]);
  }
}

export interface TryOnCutoutMeta {
  view: TryOnView;
  /**
   * Solo de perfil: a qué altura del recorte (0 arriba, 1 abajo) queda el centro del frente del
   * armazón, que es donde la varilla se une con la foto de frente.
   */
  hingeY?: number;
}

export interface TryOnCutout {
  /** WebP con transparencia, recortado al armazón. De perfil, el frente queda a la izquierda. */
  data: Buffer;
  width: number;
  height: number;
  meta: TryOnCutoutMeta;
}

const WORK_SIDE = 1400;
const MIN_LONG_SIDE = 1000;
const MIN_SHORT_SIDE = 500;
const OUTPUT_WIDTH = 1100;

/** Distancia de color al fondo donde un pixel empieza a contar y donde ya es armazón. */
const KEY_START = 24;
const KEY_FULL = 54;
/** Una sombra suave oscurece el fondo sin cambiarle el tono: hasta aquí se ignora. */
const SHADOW_LIGHT = 0.9;
const SHADOW_DARK = 0.74;
const SHADOW_TINT = 0.07;

const MAX_BORDER_NOISE = 0.22;
const MAX_CORNER_SPREAD = 110;
const MIN_SUBJECT_AREA = 0.004;
const MIN_SUBJECT_WIDTH = 0.4;
const EDGE_MARGIN = 0.004;
const MAX_TILT_DEGREES = 7;
const LEVEL_FROM_DEGREES = 0.6;
const MIN_FRONT_SYMMETRY = 0.55;
const MAX_SIDE_SYMMETRY = 0.8;
const MIN_ASPECT = 1.5;
const MAX_FRONT_ASPECT = 6;
const MIN_SHARPNESS = 0.07;

type Rgb = [number, number, number];

interface Pixels {
  data: Buffer;
  width: number;
  height: number;
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Subject {
  alpha: Float32Array;
  corners: [Rgb, Rgb, Rgb, Rgb];
  box: Box;
  area: number;
  borderNoise: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

async function load(source: sharp.Sharp): Promise<Pixels> {
  const { data, info } = await source
    .flatten({ background: '#ffffff' })
    .resize(WORK_SIDE, WORK_SIDE, { fit: 'inside', withoutEnlargement: true })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function median(values: number[]): number {
  values.sort((a, b) => a - b);
  return values[values.length >> 1];
}

function cornerColor(
  { data, width, height }: Pixels,
  right: boolean,
  bottom: boolean,
): Rgb {
  const patchW = Math.max(6, Math.round(width * 0.05));
  const patchH = Math.max(6, Math.round(height * 0.05));
  const x0 = right ? width - patchW : 0;
  const y0 = bottom ? height - patchH : 0;
  const channels: number[][] = [[], [], []];
  for (let y = y0; y < y0 + patchH; y++) {
    for (let x = x0; x < x0 + patchW; x++) {
      const at = (y * width + x) * 3;
      channels[0].push(data[at]);
      channels[1].push(data[at + 1]);
      channels[2].push(data[at + 2]);
    }
  }
  return [median(channels[0]), median(channels[1]), median(channels[2])];
}

/**
 * El fondo se estima con las cuatro esquinas y se interpola: así una luz dispareja (más clara de
 * un lado que del otro) no se confunde con el armazón.
 */
function backgroundAt(
  corners: [Rgb, Rgb, Rgb, Rgb],
  u: number,
  v: number,
  channel: number,
): number {
  const top = corners[0][channel] * (1 - u) + corners[1][channel] * u;
  const bottom = corners[2][channel] * (1 - u) + corners[3][channel] * u;
  return top * (1 - v) + bottom * v;
}

function keyOut(pixels: Pixels): {
  alpha: Float32Array;
  corners: [Rgb, Rgb, Rgb, Rgb];
} {
  const { data, width, height } = pixels;
  const corners: [Rgb, Rgb, Rgb, Rgb] = [
    cornerColor(pixels, false, false),
    cornerColor(pixels, true, false),
    cornerColor(pixels, false, true),
    cornerColor(pixels, true, true),
  ];
  const alpha = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const v = height > 1 ? y / (height - 1) : 0;
    for (let x = 0; x < width; x++) {
      const u = width > 1 ? x / (width - 1) : 0;
      const at = (y * width + x) * 3;
      let squared = 0;
      let ratioSum = 0;
      let ratioMin = Infinity;
      let ratioMax = -Infinity;
      for (let channel = 0; channel < 3; channel++) {
        const background = backgroundAt(corners, u, v, channel);
        const delta = data[at + channel] - background;
        squared += delta * delta;
        const ratio = data[at + channel] / Math.max(background, 1);
        ratioSum += ratio;
        ratioMin = Math.min(ratioMin, ratio);
        ratioMax = Math.max(ratioMax, ratio);
      }
      let value = clamp01(
        (Math.sqrt(squared) - KEY_START) / (KEY_FULL - KEY_START),
      );
      const ratio = ratioSum / 3;
      if (value > 0 && ratio < 1 && ratioMax - ratioMin < SHADOW_TINT) {
        const shade = clamp01(
          (SHADOW_LIGHT - ratio) / (SHADOW_LIGHT - SHADOW_DARK),
        );
        value = Math.min(value, shade);
      }
      alpha[y * width + x] = value;
    }
  }
  return { alpha, corners };
}

/**
 * Agrupa los pixeles vecinos que cumplen `inside` y le pasa cada grupo a `visit`, que decide con
 * su tamaño y si toca la orilla.
 */
function eachRegion(
  width: number,
  height: number,
  inside: (index: number) => boolean,
  visit: (members: Int32Array, size: number, touchesEdge: boolean) => void,
): void {
  const seen = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || !inside(start)) continue;
    let size = 0;
    let read = 0;
    let touchesEdge = false;
    stack[size++] = start;
    seen[start] = 1;
    while (read < size) {
      const index = stack[read++];
      const x = index % width;
      const y = (index - x) / width;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        touchesEdge = true;
      }
      const neighbors = [
        x > 0 ? index - 1 : -1,
        x < width - 1 ? index + 1 : -1,
        y > 0 ? index - width : -1,
        y < height - 1 ? index + width : -1,
      ];
      for (const next of neighbors) {
        if (next >= 0 && !seen[next] && inside(next)) {
          seen[next] = 1;
          stack[size++] = next;
        }
      }
    }
    visit(stack, size, touchesEdge);
  }
}

/** Quita motas sueltas y rellena los brillos del armazón que quedaron como agujeros. */
function clean(alpha: Float32Array, width: number, height: number): void {
  const total = width * height;
  const minPiece = Math.max(40, total * 0.0004);
  const maxHole = total * 0.0008;
  eachRegion(
    width,
    height,
    (index) => alpha[index] >= 0.5,
    (members, size) => {
      if (size >= minPiece) return;
      for (let i = 0; i < size; i++) alpha[members[i]] = 0;
    },
  );
  eachRegion(
    width,
    height,
    (index) => alpha[index] < 0.5,
    (members, size, touchesEdge) => {
      if (touchesEdge || size > maxHole) return;
      for (let i = 0; i < size; i++) alpha[members[i]] = 1;
    },
  );
}

function findSubject(pixels: Pixels): Subject {
  const { width, height } = pixels;
  const { alpha, corners } = keyOut(pixels);

  const ring = Math.max(2, Math.round(Math.min(width, height) * 0.025));
  let ringPixels = 0;
  let ringBusy = 0;
  for (let y = 0; y < height; y++) {
    const inRingRow = y < ring || y >= height - ring;
    for (let x = 0; x < width; x++) {
      if (!inRingRow && x >= ring && x < width - ring) continue;
      ringPixels++;
      if (alpha[y * width + x] >= 0.5) ringBusy++;
    }
  }

  clean(alpha, width, height);

  const box: Box = { left: width, top: height, right: -1, bottom: -1 };
  let area = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x] < 0.5) continue;
      area++;
      if (x < box.left) box.left = x;
      if (x > box.right) box.right = x;
      if (y < box.top) box.top = y;
      if (y > box.bottom) box.bottom = y;
    }
  }
  return { alpha, corners, box, area, borderNoise: ringBusy / ringPixels };
}

function cornerSpread(corners: [Rgb, Rgb, Rgb, Rgb]): number {
  let spread = 0;
  for (let a = 0; a < 4; a++) {
    for (let b = a + 1; b < 4; b++) {
      spread = Math.max(
        spread,
        Math.hypot(
          corners[a][0] - corners[b][0],
          corners[a][1] - corners[b][1],
          corners[a][2] - corners[b][2],
        ),
      );
    }
  }
  return spread;
}

/** Ángulo del eje largo del armazón, en grados; positivo si cae hacia la derecha. */
function tiltDegrees({ alpha, box }: Subject, width: number): number {
  let count = 0;
  let sumX = 0;
  let sumY = 0;
  for (let y = box.top; y <= box.bottom; y++) {
    for (let x = box.left; x <= box.right; x++) {
      if (alpha[y * width + x] < 0.5) continue;
      count++;
      sumX += x;
      sumY += y;
    }
  }
  const meanX = sumX / count;
  const meanY = sumY / count;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (let y = box.top; y <= box.bottom; y++) {
    for (let x = box.left; x <= box.right; x++) {
      if (alpha[y * width + x] < 0.5) continue;
      xx += (x - meanX) ** 2;
      yy += (y - meanY) ** 2;
      xy += (x - meanX) * (y - meanY);
    }
  }
  return (0.5 * Math.atan2(2 * xy, xx - yy) * 180) / Math.PI;
}

/** Qué tanto coincide el armazón con su reflejo: 1 si es simétrico de izquierda a derecha. */
function mirrorOverlap({ alpha, box }: Subject, width: number): number {
  let both = 0;
  let either = 0;
  const half = Math.floor((box.right - box.left + 1) / 2);
  for (let y = box.top; y <= box.bottom; y++) {
    for (let offset = 0; offset < half; offset++) {
      const left = alpha[y * width + box.left + offset] >= 0.5;
      const right = alpha[y * width + box.right - offset] >= 0.5;
      if (left && right) both++;
      if (left || right) either++;
    }
  }
  return either ? both / either : 0;
}

/**
 * Nitidez de los bordes del armazón, sin depender del tamaño de la foto: qué tan brusco es el
 * cambio en los bordes más marcados frente al contraste total.
 */
async function sharpness(pixels: Pixels, box: Box): Promise<number> {
  const width = 512;
  const { data, info } = await sharp(pixels.data, {
    raw: { width: pixels.width, height: pixels.height, channels: 3 },
  })
    .extract({
      left: box.left,
      top: box.top,
      width: box.right - box.left + 1,
      height: box.bottom - box.top + 1,
    })
    .resize({ width })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const height = info.height;
  if (height < 3) return 1;
  const responses: number[] = [];
  let darkest = 255;
  let lightest = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const at = y * width + x;
      const value = data[at];
      if (value < darkest) darkest = value;
      if (value > lightest) lightest = value;
      responses.push(
        Math.abs(
          data[at - 1] +
            data[at + 1] +
            data[at - width] +
            data[at + width] -
            4 * value,
        ),
      );
    }
  }
  responses.sort((a, b) => a - b);
  const strong = responses[Math.floor(responses.length * 0.98)];
  return strong / Math.max(lightest - darkest, 1);
}

/** Alto del armazón en cada columna y su centro, para saber de qué lado está el frente. */
function columnProfile(
  { alpha, box }: Subject,
  width: number,
  fromRight: boolean,
): { extent: number; center: number } {
  const columns = Math.max(3, Math.round((box.right - box.left + 1) * 0.08));
  const extents: number[] = [];
  const centers: number[] = [];
  for (let step = 0; step < columns; step++) {
    const x = fromRight ? box.right - step : box.left + step;
    let top = -1;
    let bottom = -1;
    for (let y = box.top; y <= box.bottom; y++) {
      if (alpha[y * width + x] < 0.5) continue;
      if (top < 0) top = y;
      bottom = y;
    }
    if (top < 0) continue;
    extents.push(bottom - top + 1);
    centers.push((top + bottom) / 2);
  }
  if (!extents.length) return { extent: 0, center: (box.top + box.bottom) / 2 };
  const extent = Math.max(...extents);
  return {
    extent,
    center: median(centers.filter((_, at) => extents[at] >= extent * 0.8)),
  };
}

async function cutout(
  pixels: Pixels,
  subject: Subject,
  flip: boolean,
): Promise<{ data: Buffer; width: number; height: number }> {
  const { data, width, height } = pixels;
  const { alpha, corners, box } = subject;
  const outWidth = box.right - box.left + 1;
  const outHeight = box.bottom - box.top + 1;
  const rgba = Buffer.alloc(outWidth * outHeight * 4);
  for (let y = 0; y < outHeight; y++) {
    const sourceY = box.top + y;
    const v = height > 1 ? sourceY / (height - 1) : 0;
    for (let x = 0; x < outWidth; x++) {
      const sourceX = box.left + x;
      const u = width > 1 ? sourceX / (width - 1) : 0;
      const value = alpha[sourceY * width + sourceX];
      const from = (sourceY * width + sourceX) * 3;
      const to = (y * outWidth + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        // En el borde el pixel trae fondo mezclado; se le resta para que no deje halo.
        const background = backgroundAt(corners, u, v, channel);
        const pure =
          value > 0.02 && value < 1
            ? (data[from + channel] - (1 - value) * background) / value
            : data[from + channel];
        rgba[to + channel] = Math.min(255, Math.max(0, Math.round(pure)));
      }
      rgba[to + 3] = Math.round(value * 255);
    }
  }
  let image = sharp(rgba, {
    raw: { width: outWidth, height: outHeight, channels: 4 },
  });
  if (flip) image = image.flop();
  const output = await image
    .resize({ width: OUTPUT_WIDTH, withoutEnlargement: true })
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer({ resolveWithObject: true });
  return {
    data: output.data,
    width: output.info.width,
    height: output.info.height,
  };
}

/**
 * Revisa que la foto sirva para el probador y la deja lista: quita el fondo (los lentes
 * transparentes quedan transparentes), endereza el armazón y lo recorta. Lanza
 * `TryOnPhotoError` con todos los motivos si la foto no sirve.
 */
export async function prepareTryOnPhoto(
  raw: Buffer,
  view: TryOnView,
): Promise<TryOnCutout> {
  let pixels: Pixels;
  try {
    const metadata = await sharp(raw).metadata();
    const long = Math.max(metadata.width ?? 0, metadata.height ?? 0);
    const short = Math.min(metadata.width ?? 0, metadata.height ?? 0);
    if (long < MIN_LONG_SIDE || short < MIN_SHORT_SIDE) {
      throw new TryOnPhotoError(['TOO_SMALL']);
    }
    pixels = await load(sharp(raw).rotate());
  } catch (error) {
    if (error instanceof TryOnPhotoError) throw error;
    throw new TryOnPhotoError(['UNREADABLE']);
  }

  let subject = findSubject(pixels);
  const usable = (candidate: Subject, image: Pixels) =>
    candidate.area >= image.width * image.height * MIN_SUBJECT_AREA;

  if (
    subject.borderNoise > MAX_BORDER_NOISE ||
    cornerSpread(subject.corners) > MAX_CORNER_SPREAD
  ) {
    throw new TryOnPhotoError(['BACKGROUND']);
  }
  if (!usable(subject, pixels)) throw new TryOnPhotoError(['LOW_CONTRAST']);

  const issues: TryOnIssue[] = [];
  const tilt = tiltDegrees(subject, pixels.width);
  if (view === 'front') {
    if (Math.abs(tilt) > MAX_TILT_DEGREES) {
      issues.push('TILTED');
    } else if (Math.abs(tilt) > LEVEL_FROM_DEGREES) {
      const [r, g, b] = subject.corners[0];
      const leveled = await load(
        sharp(pixels.data, {
          raw: { width: pixels.width, height: pixels.height, channels: 3 },
        }).rotate(-tilt, { background: { r, g, b } }),
      );
      const releveled = findSubject(leveled);
      if (usable(releveled, leveled)) {
        pixels = leveled;
        subject = releveled;
      }
    }
  }

  const { box } = subject;
  const boxWidth = box.right - box.left + 1;
  const boxHeight = box.bottom - box.top + 1;
  const marginX = Math.max(1, Math.round(pixels.width * EDGE_MARGIN));
  const marginY = Math.max(1, Math.round(pixels.height * EDGE_MARGIN));
  if (
    box.left < marginX ||
    box.top < marginY ||
    box.right >= pixels.width - marginX ||
    box.bottom >= pixels.height - marginY
  ) {
    issues.push('CUT_OFF');
  } else if (boxWidth < pixels.width * MIN_SUBJECT_WIDTH) {
    issues.push('TOO_FAR');
  }

  const aspect = boxWidth / boxHeight;
  const symmetry = mirrorOverlap(subject, pixels.width);
  if (view === 'front') {
    if (
      !issues.includes('TILTED') &&
      (aspect < MIN_ASPECT ||
        aspect > MAX_FRONT_ASPECT ||
        symmetry < MIN_FRONT_SYMMETRY)
    ) {
      issues.push('NOT_FRONTAL');
    }
  } else if (aspect < MIN_ASPECT || symmetry > MAX_SIDE_SYMMETRY) {
    issues.push('NOT_SIDE');
  }

  if ((await sharpness(pixels, box)) < MIN_SHARPNESS) issues.push('BLURRY');
  if (issues.length) throw new TryOnPhotoError(issues);

  if (view === 'front') {
    return { ...(await cutout(pixels, subject, false)), meta: { view } };
  }
  const left = columnProfile(subject, pixels.width, false);
  const right = columnProfile(subject, pixels.width, true);
  const front = right.extent > left.extent ? right : left;
  return {
    ...(await cutout(pixels, subject, front === right)),
    meta: {
      view,
      hingeY: Number(clamp01((front.center - box.top) / boxHeight).toFixed(4)),
    },
  };
}
