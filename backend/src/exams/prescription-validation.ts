import { BadRequestException } from '@nestjs/common';
import type {
  ContactLensDto,
  ContactLensEyeDto,
  EyeRxDto,
  PrescriptionDto,
} from './dto/exam.dto';
import type {
  ContactLensEye,
  ContactLensRx,
  EyeRx,
  Prescription,
} from './prescription';

const isQuarterStep = (value: number) =>
  Math.abs(value * 4 - Math.round(value * 4)) < 1e-9;

const fail = (message: string): never => {
  throw new BadRequestException({ message, code: 'INVALID_PRESCRIPTION' });
};

function checkDiopters(
  value: number | null | undefined,
  label: string,
  min: number,
  max: number,
): void {
  if (value === null || value === undefined) return;
  if (value < min || value > max || !isQuarterStep(value)) {
    fail(
      `${label}: debe estar entre ${min} y ${max} en pasos de 0.25 dioptrías`,
    );
  }
}

function normalizeEye(eye: EyeRxDto, side: 'OD' | 'OS'): EyeRx {
  const normalized: EyeRx = {
    sphere: eye.sphere ?? null,
    cylinder: eye.cylinder ?? null,
    axis: eye.axis ?? null,
    add: eye.add ?? null,
    prism: eye.prism ?? null,
    prismBase: eye.prismBase ?? null,
    acuity: eye.acuity ?? null,
  };
  checkDiopters(normalized.sphere, `Esfera ${side}`, -30, 30);
  checkDiopters(normalized.cylinder, `Cilindro ${side}`, -30, 30);
  if (normalized.add !== null) {
    checkDiopters(normalized.add, `Adición ${side}`, 0.25, 4);
  }
  const { axis, cylinder } = normalized;
  if (cylinder && axis === null) {
    fail(`El eje ${side} es obligatorio cuando hay cilindro`);
  }
  if (axis !== null && (!Number.isInteger(axis) || axis < 0 || axis > 180)) {
    fail(`El eje ${side} debe ser un entero de 0 a 180`);
  }
  return normalized;
}

const PUPIL_DISTANCES = [
  ['pdFar', 'La distancia interpupilar de lejos'],
  ['pdNear', 'La distancia interpupilar de cerca'],
  ['pdRight', 'La distancia interpupilar del ojo derecho'],
  ['pdLeft', 'La distancia interpupilar del ojo izquierdo'],
] as const;

/** Valida la receta y la deja completa (todo campo ausente queda en `null`). */
export function normalizePrescription(rx: PrescriptionDto): Prescription {
  const prescription: Prescription = {
    od: normalizeEye(rx.od, 'OD'),
    os: normalizeEye(rx.os, 'OS'),
    pdFar: rx.pdFar ?? null,
    pdNear: rx.pdNear ?? null,
    pdRight: rx.pdRight ?? null,
    pdLeft: rx.pdLeft ?? null,
    fittingHeight: rx.fittingHeight ?? null,
  };
  for (const [key, label] of PUPIL_DISTANCES) {
    const value = prescription[key];
    if (value !== null && value !== undefined && (value < 20 || value > 80)) {
      fail(`${label} debe estar entre 20 y 80 mm`);
    }
  }
  return prescription;
}

const normalizeContactLensEye = (eye: ContactLensEyeDto): ContactLensEye => ({
  brand: eye.brand ?? null,
  power: eye.power ?? null,
  cylinder: eye.cylinder ?? null,
  axis: eye.axis ?? null,
  add: eye.add ?? null,
  baseCurve: eye.baseCurve ?? null,
  diameter: eye.diameter ?? null,
});

export const normalizeContactLens = (rx: ContactLensDto): ContactLensRx => ({
  od: normalizeContactLensEye(rx.od),
  os: normalizeContactLensEye(rx.os),
  replacement: rx.replacement ?? null,
  notes: rx.notes ?? null,
});
