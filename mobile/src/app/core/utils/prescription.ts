import { EyeRx, Prescription } from '../models/clinic';

export const MINUS = '−';
export const STEP = 0.25;

export type RxEye = 'od' | 'os';
export type RxField = 'sphere' | 'cylinder' | 'axis' | 'add' | 'prism' | 'prismBase' | 'acuity';
export type RxMeasure = 'pdFar' | 'pdNear' | 'pdRight' | 'pdLeft' | 'fittingHeight';
export type RxProblem =
  'format' | 'step' | 'range' | 'axisRequired' | 'axisRange' | 'pupil' | 'height';

export const MEASURES: readonly RxMeasure[] = [
  'pdFar',
  'pdNear',
  'pdRight',
  'pdLeft',
  'fittingHeight',
];

export function emptyEye(): EyeRx {
  return {
    sphere: null,
    cylinder: null,
    axis: null,
    add: null,
    prism: null,
    prismBase: null,
    acuity: null,
  };
}

export function emptyPrescription(): Prescription {
  return {
    od: emptyEye(),
    os: emptyEye(),
    pdFar: null,
    pdNear: null,
    pdRight: null,
    pdLeft: null,
    fittingHeight: null,
  };
}

/** Completa una receta del API (o parcial) para que todos sus campos existan. */
export function normalizePrescription(rx: Partial<Prescription> | null | undefined): Prescription {
  const base = emptyPrescription();
  return {
    ...base,
    ...rx,
    od: { ...base.od, ...rx?.od },
    os: { ...base.os, ...rx?.os },
  };
}

export function eyeHasData(eye: EyeRx | null | undefined): boolean {
  if (!eye) return false;
  return (
    eye.sphere !== null ||
    !!eye.cylinder ||
    !!eye.add ||
    !!eye.prism ||
    !!eye.acuity ||
    eye.axis !== null
  );
}

export function prescriptionHasData(rx: Prescription | null | undefined): boolean {
  if (!rx) return false;
  return eyeHasData(rx.od) || eyeHasData(rx.os) || MEASURES.some((key) => rx[key] !== null);
}

export const isQuarterStep = (value: number) => Math.abs(value * 4 - Math.round(value * 4)) < 1e-9;

/** `2.25` → `+2.25`, `-0.5` → `−0.50`, `0` → `plano`, sin dato → `—`. */
export function formatDiopter(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  if (value === 0) return 'plano';
  return `${value > 0 ? '+' : MINUS}${Math.abs(value).toFixed(2)}`;
}

/** Texto editable de una dioptría: signo ASCII y dos decimales (`+1.50`, `-2.25`, `0.00`). */
export function diopterInputText(value: number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}`;
}

/** Lee lo que se escribe: acepta `−`, coma decimal, `+` y «plano». `null` = vacío; `NaN` = inválido. */
export function parseDiopter(text: string): number | null {
  const clean = text.trim().toLowerCase().replace(MINUS, '-').replace(',', '.');
  if (clean === '') return null;
  if (clean === 'plano' || clean === 'pl') return 0;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(clean)) return NaN;
  return Number(clean);
}

export function parseWholeNumber(text: string): number | null {
  const clean = text.trim();
  if (clean === '') return null;
  return /^\d+$/.test(clean) ? Number(clean) : NaN;
}

/** Eje con símbolo de grado: `180°`. */
export const formatAxis = (axis: number | null | undefined) =>
  axis === null || axis === undefined ? '—' : `${axis}°`;

/** Un ojo en una línea: `−2.25 −0.75 × 180° ADD +1.50`. */
export function describeEye(eye: EyeRx | null | undefined): string {
  if (!eye || (eye.sphere === null && !eye.cylinder && !eye.add)) return '—';
  const parts: string[] = [formatDiopter(eye.sphere ?? 0)];
  if (eye.cylinder) {
    parts.push(formatDiopter(eye.cylinder));
    if (eye.axis !== null && eye.axis !== undefined) parts.push(`× ${formatAxis(eye.axis)}`);
  }
  if (eye.add) parts.push(`ADD ${formatDiopter(eye.add)}`);
  return parts.join(' ');
}

/** Receta en una línea para listas: `OD −2.25 −0.75 × 180° · OI +1.50`. */
export function describePrescription(rx: Prescription | null | undefined): string {
  if (!rx) return '—';
  return `OD ${describeEye(rx.od)} · OI ${describeEye(rx.os)}`;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const roundQuarter = (value: number) => Math.round(value / STEP) * STEP;

/**
 * Siguiente valor al pulsar flecha arriba (`+1`) o abajo (`-1`). Dioptrías en pasos de 0.25 (con
 * `big`, de 1.00); eje de 1° (de 10°) y circular. En adición, bajar del mínimo la borra.
 */
export function stepField(
  field: RxField,
  current: number | null,
  direction: 1 | -1,
  big = false,
): number | null {
  if (field === 'axis') {
    const step = big ? 10 : 1;
    const from = current ?? (direction > 0 ? 0 : 181);
    return clamp(from + direction * step, 0, 180);
  }
  if (field === 'prism') {
    const next = roundQuarter((current ?? 0) + direction * (big ? 1 : 0.5));
    return next <= 0 ? null : clamp(next, 0.5, 30);
  }
  const step = big ? 1 : STEP;
  if (field === 'add') {
    const next = roundQuarter((current ?? 0) + direction * step);
    return next < 0.25 ? null : clamp(next, 0.25, 4);
  }
  return clamp(roundQuarter((current ?? 0) + direction * step), -30, 30);
}

/** Pasa el cilindro del signo negativo al positivo (o al revés) sin cambiar la corrección. */
export function transposeCylinder(eye: EyeRx): EyeRx {
  if (!eye.cylinder || eye.axis === null) return eye;
  const axis = (eye.axis + 90) % 180;
  return {
    ...eye,
    sphere: (eye.sphere ?? 0) + eye.cylinder,
    cylinder: -eye.cylinder,
    axis: axis === 0 ? 180 : axis,
  };
}

export type RxProblems = Partial<Record<string, RxProblem>>;

function eyeProblems(eye: EyeRx, side: RxEye, problems: RxProblems): void {
  const diopter = (field: 'sphere' | 'cylinder', min: number, max: number) => {
    const value = eye[field];
    if (value === null) return;
    if (!isQuarterStep(value)) problems[`${side}.${field}`] = 'step';
    else if (value < min || value > max) problems[`${side}.${field}`] = 'range';
  };
  diopter('sphere', -30, 30);
  diopter('cylinder', -30, 30);
  if (eye.add !== null) {
    if (!isQuarterStep(eye.add)) problems[`${side}.add`] = 'step';
    else if (eye.add < 0.25 || eye.add > 4) problems[`${side}.add`] = 'range';
  }
  if (eye.cylinder && eye.axis === null) problems[`${side}.axis`] = 'axisRequired';
  else if (eye.axis !== null && (!Number.isInteger(eye.axis) || eye.axis < 0 || eye.axis > 180)) {
    problems[`${side}.axis`] = 'axisRange';
  }
}

/** Problemas de una receta por campo (`od.sphere`, `os.axis`, `pdFar`…); vacío si está bien. */
export function prescriptionProblems(rx: Prescription): RxProblems {
  const problems: RxProblems = {};
  eyeProblems(rx.od, 'od', problems);
  eyeProblems(rx.os, 'os', problems);
  for (const key of ['pdFar', 'pdNear', 'pdRight', 'pdLeft'] as const) {
    const value = rx[key];
    if (value !== null && (value < 20 || value > 80)) problems[key] = 'pupil';
  }
  if (rx.fittingHeight !== null && (rx.fittingHeight < 0 || rx.fittingHeight > 60)) {
    problems['fittingHeight'] = 'height';
  }
  return problems;
}

/** Receta lista para mandar al API: nada de `NaN` ni textos vacíos. */
export function cleanPrescription(rx: Prescription): Prescription {
  const eye = (source: EyeRx): EyeRx => ({
    ...source,
    prismBase: source.prism ? source.prismBase || null : null,
    acuity: source.acuity?.trim() || null,
  });
  return { ...rx, od: eye(rx.od), os: eye(rx.os) };
}
