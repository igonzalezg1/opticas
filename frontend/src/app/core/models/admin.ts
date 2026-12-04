import { BillingInterval, PlanKey, SubscriptionStatus, UserRole } from './models';

export interface AdminSubscription {
  /** Lo que tendría la óptica con el cobro prendido. */
  state: SubscriptionStatus;
  plan: PlanKey;
  interval: BillingInterval;
  trialEndsAt: string | null;
  paidUntil: string | null;
  /** Hasta cuándo puede registrar; `null` si se renueva sola. */
  accessUntil: string | null;
  cardLast4: string | null;
  cardBrand: string | null;
  inConekta: boolean;
}

export interface AdminOpticaBusiness {
  ownerName: string | null;
  ownerEmail: string | null;
  /** Total pagado a Nítido, pesos MXN. */
  paid: number;
  subscription: AdminSubscription;
}

export interface AdminOpticaRef extends AdminOpticaBusiness {
  id: number;
  name: string;
  active: boolean;
  createdAt: string;
}

export interface AdminCharge {
  id: number;
  opticaId: number;
  opticaName: string;
  orderId: string;
  amount: number;
  plan: PlanKey;
  interval: BillingInterval;
  description: string;
  cardLast4: string | null;
  createdAt: string;
}

export interface AdminAccount {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  active: boolean;
  approved: boolean;
  emailVerified: boolean;
  createdAt: string;
  optica: { id: number; name: string; active: boolean } | null;
}

export type AdminAccountStatus = 'active' | 'inactive' | 'pending';

export interface AdminAccountChanges {
  name?: string;
  active?: boolean;
  approved?: boolean;
  emailVerified?: boolean;
}

export interface AdminBusiness {
  billingEnabled: boolean;
  subscriptions: Record<SubscriptionStatus, number>;
  /** Ingreso mensual recurrente de las suscripciones activas. */
  mrr: number;
  revenue: { month: number; previous: number; total: number };
  /** Últimos 12 meses (`YYYY-MM`), del más viejo al actual. */
  months: { month: string; revenue: number; opticas: number }[];
  newOpticas30: number;
  pendingAccounts: number;
  recentCharges: AdminCharge[];
  recentOpticas: AdminOpticaRef[];
  trialsEnding: AdminOpticaRef[];
  pastDue: AdminOpticaRef[];
  /** Correos en cola; `failing` son los que ya fallaron al menos una vez. */
  mail: { queued: number; failing: number; lastError: string | null };
}

export interface AdminOptica extends AdminOpticaBusiness {
  id: number;
  name: string;
  slug: string;
  active: boolean;
  published: boolean;
  createdAt: string;
  branchCount: number;
  accountCount: number;
  publishedProducts: number;
  activeReservations: number;
  plan: PlanKey;
  subscriptionStatus: SubscriptionStatus;
}

export interface AdminOpticaDetail extends AdminOptica {
  branches: {
    id: number;
    name: string;
    city: string | null;
    state: string | null;
    active: boolean;
  }[];
  staff: {
    id: number;
    name: string;
    email: string;
    role: UserRole;
    active: boolean;
    approved: boolean;
    emailVerified: boolean;
  }[];
  charges: AdminCharge[];
}

export interface AdminCustomer {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  active: boolean;
  createdAt: string;
  reservationCount: number;
}

export interface AdminSummary {
  opticas: { total: number; active: number; published: number };
  staffAccounts: number;
  customers: number;
  publishedProducts: number;
  reservations: { active: number; thisMonth: number };
  sales: { thisMonthCount: number; thisMonthAmount: number };
  business: AdminBusiness;
}

export interface AdminListQuery {
  q?: string;
  page?: number;
  limit?: number;
}

export interface AdminOpticaChanges {
  name?: string;
  active?: boolean;
  published?: boolean;
}

export interface NewOpticaPayload {
  name: string;
  adminName: string;
  adminEmail: string;
}

export interface NewOpticaResult {
  optica: AdminOptica;
  admin: { id: number; name: string; email: string };
  inviteSent: boolean;
}

export interface BillingSwitch {
  enabled: boolean;
  changedAt: string | null;
  changedBy: string | null;
}

export interface AdminBilling extends BillingSwitch {
  conekta: { privateKey: boolean; publicKey: boolean; simulated: boolean };
}

export interface SyncedPlan {
  id: string;
  price: number;
  created: boolean;
}
