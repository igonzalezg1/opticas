import { inject, Injectable } from '@angular/core';
import {
  AdminCustomer,
  AdminListQuery,
  AdminOptica,
  AdminOpticaChanges,
  AdminOpticaDetail,
  AdminSummary,
  BillingSwitch,
  NewOpticaPayload,
  NewOpticaResult,
} from '../models/admin';
import { Page } from '../models/models';
import { ApiClient } from './api-client';

/** Consola del administrador de la plataforma; todo sale con la sesión `admin`. */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly client = inject(ApiClient).withSession('admin');

  readonly summary = () => this.client.get<AdminSummary>('/admin/summary');

  readonly opticas = (query: AdminListQuery = {}) =>
    this.client.get<Page<AdminOptica>>('/admin/opticas', { ...query });

  readonly optica = (id: number) => this.client.get<AdminOpticaDetail>(`/admin/opticas/${id}`);

  readonly createOptica = (payload: NewOpticaPayload) =>
    this.client.post<NewOpticaResult>('/admin/opticas', payload);

  readonly updateOptica = (id: number, changes: AdminOpticaChanges) =>
    this.client.patch<AdminOptica>(`/admin/opticas/${id}`, changes);

  readonly customers = (query: AdminListQuery = {}) =>
    this.client.get<Page<AdminCustomer>>('/admin/customers', { ...query });

  readonly updateCustomer = (id: number, active: boolean) =>
    this.client.patch<AdminCustomer>(`/admin/customers/${id}`, { active });

  readonly billing = () => this.client.get<BillingSwitch>('/admin/billing');

  readonly setBilling = (enabled: boolean) =>
    this.client.patch<BillingSwitch>('/admin/billing', { enabled });
}
