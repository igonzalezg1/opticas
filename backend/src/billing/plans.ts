import { registerSimulatedPrice } from './conekta-simulated.client';

/**
 * Planes de Nítido. Se cobran por óptica con Conekta (MXN, IVA incluido). El límite es de
 * cuentas ligadas a la óptica: las que entran con su código o da de alta su dueño.
 * Toda óptica nueva empieza con una prueba de 14 días del plan Básico, sin tarjeta.
 */
export type PlanKey = 'basico' | 'optica' | 'red';
export type BillingInterval = 'month' | 'year';

export const TRIAL_DAYS = 14;
/** Días de gracia tras un cobro fallido antes de pasar a solo lectura. */
export const GRACE_DAYS = 3;

export interface PlanDefinition {
  key: PlanKey;
  name: string;
  tagline: string;
  /** Pesos MXN, IVA incluido. El anual equivale a 10 meses. */
  prices: Record<BillingInterval, number>;
  /** Cuentas activas en la óptica; `null` = sin límite. */
  maxSeats: number | null;
  features: string[];
}

export const PLANS: Record<PlanKey, PlanDefinition> = {
  basico: {
    key: 'basico',
    name: 'Básico',
    tagline: 'Para una óptica con su equipo',
    prices: { month: 499, year: 4990 },
    maxSeats: 4,
    features: [
      'Hasta 4 cuentas',
      'Tu óptica y tu catálogo en el portal',
      'Pacientes, exámenes y agenda',
      'Punto de venta, laboratorio e inventario',
      'Caja, facturación y reportes',
    ],
  },
  optica: {
    key: 'optica',
    name: 'Óptica',
    tagline: 'Para equipos que crecen',
    prices: { month: 899, year: 8990 },
    maxSeats: 12,
    features: ['Hasta 12 cuentas', 'Todo lo del plan Básico'],
  },
  red: {
    key: 'red',
    name: 'Cadena',
    tagline: 'Para varias sucursales y equipos grandes',
    prices: { month: 1799, year: 17990 },
    maxSeats: null,
    features: ['Cuentas ilimitadas', 'Todo lo del plan Óptica'],
  },
};

export const PLAN_KEYS = Object.keys(PLANS) as PlanKey[];
export const INTERVALS: BillingInterval[] = ['month', 'year'];
const RANK: Record<PlanKey, number> = { basico: 0, optica: 1, red: 2 };
export const isUpgrade = (from: PlanKey, to: PlanKey) => RANK[to] > RANK[from];

const INTERVAL_SLUG: Record<BillingInterval, string> = {
  month: 'mensual',
  year: 'anual',
};

/** Id del plan en Conekta, p. ej. `nitido-basico-mensual`. */
export const conektaPlanId = (plan: PlanKey, interval: BillingInterval) =>
  `nitido-${plan}-${INTERVAL_SLUG[interval]}`;

for (const plan of PLAN_KEYS) {
  for (const interval of INTERVALS) {
    registerSimulatedPrice(
      conektaPlanId(plan, interval),
      PLANS[plan].prices[interval],
    );
  }
}

export function parseConektaPlanId(
  id: string | null | undefined,
): { plan: PlanKey; interval: BillingInterval } | null {
  const match = /^nitido-(basico|optica|red)-(mensual|anual)$/.exec(id ?? '');
  if (!match) return null;
  return {
    plan: match[1] as PlanKey,
    interval: match[2] === 'anual' ? 'year' : 'month',
  };
}

/** Lo que aporta al mes (el anual repartido en 12). */
export const monthlyValue = (plan: PlanKey, interval: BillingInterval) =>
  interval === 'year' ? PLANS[plan].prices.year / 12 : PLANS[plan].prices.month;

/**
 * Lo que se cobra al subir de plan a mitad del periodo: la diferencia mensual por los días que
 * faltan. Redondeado a pesos; 0 si no hay diferencia.
 */
export function upgradeCharge(
  from: PlanKey,
  to: PlanKey,
  interval: BillingInterval,
  remainingMs: number,
  periodMs: number,
): number {
  if (remainingMs <= 0 || periodMs <= 0) return 0;
  const diff = PLANS[to].prices[interval] - PLANS[from].prices[interval];
  if (diff <= 0) return 0;
  return Math.round(diff * Math.min(1, remainingMs / periodMs));
}
