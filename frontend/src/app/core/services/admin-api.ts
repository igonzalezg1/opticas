import { inject, Injectable } from '@angular/core';
import {
  AdminAccount,
  AdminAccountChanges,
  AdminAccountStatus,
  AdminBilling,
  AdminCharge,
  AdminCustomer,
  AdminListQuery,
  AdminOptica,
  AdminOpticaChanges,
  AdminOpticaDetail,
  AdminSummary,
  NewOpticaPayload,
  NewOpticaResult,
  SyncedPlan,
} from '../models/admin';
import { Page, PlanKey, SubscriptionStatus, UserRole } from '../models/models';
import { ApiClient } from './api-client';

/** Consola del administrador de la plataforma; todo sale con la sesión `admin`. */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly client = inject(ApiClient).withSession('admin');

  readonly summary = () => this.client.get<AdminSummary>('/admin/summary');

  readonly opticas = (query: AdminListQuery & { state?: SubscriptionStatus | 'inactive' } = {}) =>
    this.client.get<Page<AdminOptica>>('/admin/opticas', { ...query });

  readonly optica = (id: number) => this.client.get<AdminOpticaDetail>(`/admin/opticas/${id}`);

  readonly createOptica = (payload: NewOpticaPayload) =>
    this.client.post<NewOpticaResult>('/admin/opticas', payload);

  readonly updateOptica = (id: number, changes: AdminOpticaChanges) =>
    this.client.patch<AdminOptica>(`/admin/opticas/${id}`, changes);

  readonly grant = (id: number, body: { trialEndsAt?: string; plan?: PlanKey }) =>
    this.client.patch<AdminOpticaDetail>(`/admin/opticas/${id}/subscription`, body);

  readonly cancelSubscription = (id: number) =>
    this.client.post<AdminOpticaDetail>(`/admin/opticas/${id}/subscription/cancel`, {});

  readonly refreshSubscription = (id: number) =>
    this.client.post<AdminOpticaDetail>(`/admin/opticas/${id}/subscription/refresh`, {});

  readonly accounts = (
    query: AdminListQuery & {
      role?: UserRole;
      opticaId?: number;
      status?: AdminAccountStatus;
    } = {},
  ) => this.client.get<Page<AdminAccount>>('/admin/accounts', { ...query });

  readonly updateAccount = (id: number, changes: AdminAccountChanges) =>
    this.client.patch<AdminAccount>(`/admin/accounts/${id}`, changes);

  readonly sendPasswordReset = (id: number) =>
    this.client.post<{ sent: boolean }>(`/admin/accounts/${id}/password-reset`, {});

  readonly signOutAccount = (id: number) =>
    this.client.post<void>(`/admin/accounts/${id}/sign-out`, {});

  readonly charges = (
    query: AdminListQuery & { opticaId?: number; from?: string; to?: string } = {},
  ) => this.client.get<Page<AdminCharge> & { amount: number }>('/admin/charges', { ...query });

  readonly customers = (query: AdminListQuery = {}) =>
    this.client.get<Page<AdminCustomer>>('/admin/customers', { ...query });

  readonly updateCustomer = (id: number, active: boolean) =>
    this.client.patch<AdminCustomer>(`/admin/customers/${id}`, { active });

  readonly billing = () => this.client.get<AdminBilling>('/admin/billing');

  readonly setBilling = (enabled: boolean) =>
    this.client.patch<AdminBilling>('/admin/billing', { enabled });

  readonly syncPlans = () => this.client.post<SyncedPlan[]>('/admin/billing/sync-plans', {});
}
