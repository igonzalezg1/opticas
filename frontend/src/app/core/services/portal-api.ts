import { inject, Injectable } from '@angular/core';
import {
  CatalogQuery,
  LeadPayload,
  LeadStatus,
  LeadView,
  AccountChanges,
  ChatMessage,
  OpticaDirectoryQuery,
  PickupAppointment,
  PickupAvailability,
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
import { Page, User } from '../models/models';
import { ApiClient } from './api-client';

/** Portal público, apartados y chat del cliente con su sesión, y bandeja del personal. */
@Injectable({ providedIn: 'root' })
export class PortalApi {
  private readonly client = inject(ApiClient);
  private readonly portal = this.client.withSession('portal');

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

  readonly reserve = (payload: ReservePayload) =>
    this.portal.post<PublicReservation>('/portal/reservations', payload);

  readonly myReservations = () => this.portal.get<PublicReservation[]>('/portal/reservations');

  readonly cancelMyReservation = (code: string) =>
    this.portal.post<PublicReservation>(`/portal/reservations/${encodeURIComponent(code)}/cancel`);

  readonly reservationMessages = (code: string, after?: number) =>
    this.portal.get<ChatMessage[]>(`/portal/reservations/${encodeURIComponent(code)}/messages`, {
      after,
    });

  readonly sendReservationMessage = (code: string, body: string) =>
    this.portal.post<ChatMessage>(`/portal/reservations/${encodeURIComponent(code)}/messages`, {
      body,
    });

  readonly pickupAvailability = (code: string, date: string) =>
    this.portal.get<PickupAvailability>(
      `/portal/reservations/${encodeURIComponent(code)}/availability`,
      { date },
    );

  readonly schedulePickup = (code: string, startsAt: string) =>
    this.portal.post<PickupAppointment>(
      `/portal/reservations/${encodeURIComponent(code)}/appointment`,
      { startsAt },
    );

  readonly cancelPickup = (code: string) =>
    this.portal.delete<null>(`/portal/reservations/${encodeURIComponent(code)}/appointment`);

  readonly updateAccount = (changes: AccountChanges) =>
    this.portal.patch<User>('/users/me', changes);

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

  readonly staffReservationMessages = (id: number, after?: number) =>
    this.client.get<ChatMessage[]>(`/reservations/${id}/messages`, { after });

  readonly sendStaffReservationMessage = (id: number, body: string) =>
    this.client.post<ChatMessage>(`/reservations/${id}/messages`, { body });

  readonly leads = (query: { status?: LeadStatus; page?: number; limit?: number } = {}) =>
    this.client.get<Page<LeadView>>('/leads', { ...query });

  readonly updateLead = (id: number, status: LeadStatus) =>
    this.client.patch<LeadView>(`/leads/${id}`, { status });
}
