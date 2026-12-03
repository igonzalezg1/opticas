/** `admin` administra la plataforma, `customer` es el cliente del portal y el resto es personal de una óptica. */
export type UserRole =
  'admin' | 'owner' | 'optometrist' | 'seller' | 'cashier' | 'lab' | 'customer';

/** Roles que se pueden dar al personal de una óptica. */
export const OPTICA_ROLES: UserRole[] = ['owner', 'optometrist', 'seller', 'cashier', 'lab'];

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  /** Sucursal donde trabaja; `null` = todas (el dueño). */
  branchId: number | null;
  optica: { id: number; name: string; slug: string } | null;
}

export interface AuthResponse {
  user: User;
}

export type RegisterMode = 'create_optica' | 'join_optica';

export interface RegisterPayload {
  mode: RegisterMode;
  name: string;
  email: string;
  password: string;
  opticaName?: string;
  opticaCode?: string;
  /** Sucursal donde trabajará quien se une con el código. */
  branchId?: number;
  /** Estado y ciudad de la primera sucursal. */
  state?: string;
  city?: string;
  acceptTerms: boolean;
}

export interface JoinBranch {
  id: number;
  name: string;
  city: string | null;
  state: string | null;
}

/** Lo que muestra el registro con código: la óptica y las sucursales entre las que se elige. */
export interface JoinInfo {
  optica: { name: string };
  branches: JoinBranch[];
}

export interface RegisterResponse {
  email: string;
  /** Se unió con el código de una óptica: entra cuando su dueño lo apruebe. */
  pendingApproval: boolean;
}

export type VerifyResponse = AuthResponse | { pendingApproval: true };

/** Toda lista paginada del API. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface MexicoState {
  code: string;
  name: string;
  timezone: string;
}

/** Datos para facturar (CFDI 4.0). */
export interface FiscalData {
  rfc: string;
  legalName: string;
  taxRegime: string;
  cfdiUse: string;
  postalCode: string;
}

export interface Optica {
  id: number;
  name: string;
  slug: string;
  joinCode: string;
  timezone: string;
  active: boolean;
  description: string | null;
  logoImageId: string | null;
  phone: string | null;
  whatsapp: string | null;
  contactEmail: string | null;
  website: string | null;
  /** Aparece en el portal público. */
  published: boolean;
  /** Horas que dura un apartado del portal. */
  reservationHours: number;
  maxActiveReservations: number;
  fiscal: FiscalData | null;
  createdAt: string;
}

export type OpticaProfileChanges = Partial<
  Pick<
    Optica,
    | 'name'
    | 'description'
    | 'logoImageId'
    | 'phone'
    | 'whatsapp'
    | 'contactEmail'
    | 'website'
    | 'published'
    | 'reservationHours'
    | 'maxActiveReservations'
    | 'fiscal'
  >
>;

/** Tramo de atención en la hora de la sucursal, de "09:00" a "14:00". */
export interface TimeRange {
  from: string;
  to: string;
}

/**
 * Horario de atención de una sucursal. `week[0]` es lunes y `week[6]` domingo; un día sin tramos
 * está cerrado.
 */
export interface BranchSchedule {
  week: TimeRange[][];
  /** Días en que no se atiende aunque toque, "2026-12-25". */
  closedDates: string[];
}

export interface Branch {
  id: number;
  opticaId: number;
  name: string;
  street: string | null;
  neighborhood: string | null;
  city: string | null;
  /** Código del estado, p. ej. `JAL`. */
  state: string | null;
  postalCode: string | null;
  phone: string | null;
  whatsapp: string | null;
  /** Con horario lo escribe el API a partir de `schedule`. */
  hours: string | null;
  /** Sin horario, la agenda ofrece de 9:00 a 19:00. */
  schedule: BranchSchedule | null;
  latitude: number | null;
  longitude: number | null;
  timezone: string;
  active: boolean;
  createdAt: string;
}

export type BranchPayload = Partial<
  Pick<
    Branch,
    | 'street'
    | 'neighborhood'
    | 'city'
    | 'state'
    | 'postalCode'
    | 'phone'
    | 'whatsapp'
    | 'hours'
    | 'schedule'
    | 'latitude'
    | 'longitude'
    | 'timezone'
    | 'active'
  >
> & { name?: string };

/** Lo que se sabe de un código postal: llena el domicilio y ubica el mapa. */
export interface PostalCodeInfo {
  postalCode: string;
  /** Código del estado, p. ej. `JAL`. */
  state: string;
  /** Municipio o alcaldía. */
  city: string;
  neighborhoods: string[];
  latitude: number;
  longitude: number;
}

export interface StaffMember {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  branchId: number | null;
  /** Porcentaje de comisión sobre sus ventas. */
  commissionRate: number;
  active: boolean;
  emailVerified: boolean;
  /** `false`: se registró con el código de la óptica y espera aprobación. */
  approved: boolean;
  createdAt: string;
}

export type StaffOption = Pick<StaffMember, 'id' | 'name' | 'role' | 'branchId'>;

export interface StaffPayload {
  name?: string;
  email?: string;
  role?: UserRole;
  branchId?: number | null;
  commissionRate?: number;
  active?: boolean;
}

export interface StoredImage {
  id: string;
  url: string;
  width?: number;
  height?: number;
}

export type PlanKey = 'basico' | 'optica' | 'red';
export type BillingInterval = 'month' | 'year';
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled' | 'expired';

export interface Plan {
  key: PlanKey;
  name: string;
  tagline: string;
  /** Pesos MXN con IVA; el anual equivale a 10 meses. */
  prices: Record<BillingInterval, number>;
  /** `null` = cuentas ilimitadas. */
  maxSeats: number | null;
  features: string[];
}

export interface PlanCatalog {
  /** `false`: el cobro está apagado y Nítido es gratis. */
  billingEnabled: boolean;
  trialDays: number;
  /** Llave pública de Conekta para su formulario de tarjeta; `null` si no hay pagos. */
  publicKey: string | null;
  /** `true`: no hay pasarela; se manda un token de prueba en vez de tokenizar la tarjeta. */
  simulated: boolean;
  plans: Plan[];
}

export interface BillingCharge {
  id: number;
  amount: number;
  plan: PlanKey;
  interval: BillingInterval;
  description: string;
  cardLast4: string | null;
  createdAt: string;
}

export interface BillingStatus {
  /** `false`: el cobro está apagado; nadie queda en solo lectura ni hay plan que contratar. */
  billingEnabled: boolean;
  plan: PlanKey;
  interval: BillingInterval;
  nextPlan: PlanKey;
  nextInterval: BillingInterval;
  status: SubscriptionStatus;
  access: 'full' | 'read_only';
  trialEndsAt: string;
  paidUntil: string | null;
  daysLeft: number | null;
  autoRenew: boolean;
  seats: { used: number; max: number | null };
  card: { brand: string; last4: string } | null;
  charges: BillingCharge[];
}
