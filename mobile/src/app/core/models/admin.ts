import { PlanKey, SubscriptionStatus, UserRole } from './models';

export interface AdminOptica {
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
  staff: { id: number; name: string; email: string; role: UserRole; active: boolean }[];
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
