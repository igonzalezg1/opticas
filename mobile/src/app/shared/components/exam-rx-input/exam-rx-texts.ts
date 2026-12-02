import { EyeRx, Prescription } from '../../../core/models/clinic';
import {
  diopterInputText,
  MEASURES,
  parseDiopter,
  parseWholeNumber,
  RxEye,
  RxField,
  RxMeasure,
} from '../../../core/utils/prescription';

export type RxTexts = Record<string, string>;

export const EYES: readonly RxEye[] = ['od', 'os'];

const number = (value: number | null) => (value === null || Number.isNaN(value) ? null : value);

function parseEye(texts: RxTexts, eye: RxEye): EyeRx {
  const read = (field: RxField) => texts[`${eye}.${field}`] ?? '';
  return {
    sphere: number(parseDiopter(read('sphere'))),
    cylinder: number(parseDiopter(read('cylinder'))),
    axis: number(parseWholeNumber(read('axis'))),
    add: number(parseDiopter(read('add'))),
    prism: number(parseDiopter(read('prism'))),
    prismBase: read('prismBase') || null,
    acuity: read('acuity').trim() || null,
  };
}

export function prescriptionFromTexts(texts: RxTexts): Prescription {
  const measure = (key: RxMeasure) => number(parseDiopter(texts[key] ?? ''));
  return {
    od: parseEye(texts, 'od'),
    os: parseEye(texts, 'os'),
    pdFar: measure('pdFar'),
    pdNear: measure('pdNear'),
    pdRight: measure('pdRight'),
    pdLeft: measure('pdLeft'),
    fittingHeight: measure('fittingHeight'),
  };
}

export function textsFromPrescription(rx: Prescription): RxTexts {
  const texts: RxTexts = {};
  for (const eye of EYES) {
    const side = rx[eye];
    texts[`${eye}.sphere`] = diopterInputText(side.sphere);
    texts[`${eye}.cylinder`] = diopterInputText(side.cylinder);
    texts[`${eye}.axis`] = side.axis === null ? '' : String(side.axis);
    texts[`${eye}.add`] = diopterInputText(side.add);
    texts[`${eye}.prism`] = side.prism ? String(side.prism) : '';
    texts[`${eye}.prismBase`] = side.prismBase ?? '';
    texts[`${eye}.acuity`] = side.acuity ?? '';
  }
  for (const key of MEASURES) texts[key] = rx[key] === null ? '' : String(rx[key]);
  return texts;
}

/** Cambia el signo del texto de una dioptría: `+1.25` ↔ `-1.25`; vacío queda en `-`. */
export function toggleSignText(text: string): string {
  const digits = text.trim().replace(/^[+\-−]/, '');
  return text.trim().startsWith('-') || text.trim().startsWith('−') ? `+${digits}` : `-${digits}`;
}
