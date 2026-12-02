import { inject, Injectable } from '@angular/core';
import {
  CatalogQuery,
  LeadPayload,
  LeadStatus,
  LeadView,
  OpticaDirectoryQuery,
  PhoneCodeResponse,
  PublicLocation,
  PublicOptica,
  PublicOpticaProfile,
  PublicProduct,
  PublicReservation,
  ReservationListQuery,
  ReservationSummary,
  ReservePayload,
  StaffReservation,
  StaffReservationDetail,
} from '../models/portal';
import { Page } from '../models/models';
import { ApiClient } from './api-client';

/** Portal público (sin sesión) y bandeja de apartados y contactos del personal. */
@Injectable({ providedIn: 'root' })
export class PortalApi {
  private readonly client = inject(ApiClient);

  readonly opticas = (query: OpticaDirectoryQuery = {}) =>
    this.client.get<Page<PublicOptica>>('/public/opticas', { ...query });

  readonly locations = () => this.client.get<PublicLocation[]>('/public/locations');

  readonly optica = (slug: string) =>
    this.client.get<PublicOpticaProfile>(`/public/opticas/${encodeURIComponent(slug)}`);

  readonly opticaProducts = (slug: string, query: CatalogQuery = {}) =>
    this.client.get<Page<PublicProduct>>(`/public/opticas/${encodeURIComponent(slug)}/products`, {
      ...query,
    });

  readonly opticaBrands = (slug: string) =>
    this.client.get<string[]>(`/public/opticas/${encodeURIComponent(slug)}/brands`);

  readonly products = (query: CatalogQuery = {}) =>
    this.client.get<Page<PublicProduct>>('/public/products', { ...query });

  readonly product = (id: number) => this.client.get<PublicProduct>(`/public/products/${id}`);

  readonly requestPhoneCode = (phone: string) =>
    this.client.post<PhoneCodeResponse>('/public/phone/request', { phone });

  readonly verifyPhoneCode = (phone: string, code: string) =>
    this.client.post<{ phoneToken: string }>('/public/phone/verify', { phone, code });

  readonly reserve = (payload: ReservePayload) =>
    this.client.post<PublicReservation>('/public/reservations', payload);

  readonly myReservations = (phoneToken: string) =>
    this.client.get<PublicReservation[]>('/public/reservations', { phoneToken });

  readonly cancelMyReservation = (code: string, phone: string) =>
    this.client.post<PublicReservation>(`/public/reservations/${encodeURIComponent(code)}/cancel`, {
      phone,
    });

  readonly sendLead = (payload: LeadPayload) =>
    this.client.post<{ received: boolean }>('/public/leads', payload);

  readonly reservations = (query: ReservationListQuery = {}) =>
    this.client.get<Page<StaffReservation>>('/reservations', { ...query });

  readonly reservationSummary = () => this.client.get<ReservationSummary>('/reservations/summary');

  readonly reservation = (id: number) =>
    this.client.get<StaffReservationDetail>(`/reservations/${id}`);

  readonly confirmReservation = (id: number) =>
    this.client.post<StaffReservation>(`/reservations/${id}/confirm`);

  readonly rejectReservation = (id: number, reason: string) =>
    this.client.post<StaffReservation>(`/reservations/${id}/reject`, { reason });

  readonly extendReservation = (id: number, hours: number) =>
    this.client.post<StaffReservation>(`/reservations/${id}/extend`, { hours });

  readonly leads = (query: { status?: LeadStatus; page?: number; limit?: number } = {}) =>
    this.client.get<Page<LeadView>>('/leads', { ...query });

  readonly updateLead = (id: number, status: LeadStatus) =>
    this.client.patch<LeadView>(`/leads/${id}`, { status });
}
