/** Graduación de un ojo. Dioptrías en pasos de 0.25; el eje en grados (0–180). */
export interface EyeRx {
  sphere: number | null;
  cylinder: number | null;
  axis: number | null;
  /** Adición para cerca (bifocal/progresivo). */
  add: number | null;
  prism?: number | null;
  /** Base del prisma: `up`, `down`, `in`, `out`. */
  prismBase?: string | null;
  /** Agudeza visual lograda con esta graduación, p. ej. `20/20`. */
  acuity?: string | null;
}

/** Receta de lentes: OD = ojo derecho, OS = ojo izquierdo (OI). */
export interface Prescription {
  od: EyeRx;
  os: EyeRx;
  /** Distancia interpupilar en mm: de lejos, de cerca y monocular por ojo. */
  pdFar?: number | null;
  pdNear?: number | null;
  pdRight?: number | null;
  pdLeft?: number | null;
  /** Altura de montaje para progresivos, mm. */
  fittingHeight?: number | null;
}

/** Agudeza visual sin y con corrección, por ojo y binocular. */
export interface VisualAcuity {
  odUncorrected?: string | null;
  osUncorrected?: string | null;
  odCorrected?: string | null;
  osCorrected?: string | null;
  bothCorrected?: string | null;
  near?: string | null;
}

/** Queratometría por ojo: curvas (dioptrías) y eje. */
export interface Keratometry {
  odK1?: number | null;
  odK2?: number | null;
  odAxis?: number | null;
  osK1?: number | null;
  osK2?: number | null;
  osAxis?: number | null;
}

export interface ContactLensEye {
  brand?: string | null;
  power: number | null;
  cylinder?: number | null;
  axis?: number | null;
  add?: number | null;
  baseCurve?: number | null;
  diameter?: number | null;
}

export interface ContactLensRx {
  od: ContactLensEye;
  os: ContactLensEye;
  /** Reemplazo: `daily`, `biweekly`, `monthly`, `yearly`. */
  replacement?: string | null;
  notes?: string | null;
}

/** Lo que se le manda a hacer al laboratorio además de la graduación. */
export interface LensDetail {
  /** `single_vision`, `bifocal`, `progressive`, `occupational`. */
  design?: string | null;
  /** CR-39, policarbonato, alto índice 1.67… */
  material?: string | null;
  /** Antirreflejante, fotocromático, filtro azul, polarizado… */
  treatments?: string[];
  tint?: string | null;
  notes?: string | null;
}
