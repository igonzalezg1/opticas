import {
  ChatMessage,
  LeadStatus,
  LeadView,
  ReservationListQuery,
  ReservationSummary,
  StaffReservation,
  StaffReservationDetail,
} from '../models/portal';
import { Page } from '../models/models';
import { apiClient } from './api-client';

/** Bandeja de apartados y contactos del personal; las rutas públicas del portal viven solo en la web. */
export const portalApi = {
  reservations: (query: ReservationListQuery = {}) =>
    apiClient.get<Page<StaffReservation>>('/reservations', { ...query }),

  reservationSummary: () => apiClient.get<ReservationSummary>('/reservations/summary'),

  reservation: (id: number) => apiClient.get<StaffReservationDetail>(`/reservations/${id}`),

  confirmReservation: (id: number) =>
    apiClient.post<StaffReservation>(`/reservations/${id}/confirm`),

  rejectReservation: (id: number, reason: string) =>
    apiClient.post<StaffReservation>(`/reservations/${id}/reject`, { reason }),

  extendReservation: (id: number, hours: number) =>
    apiClient.post<StaffReservation>(`/reservations/${id}/extend`, { hours }),

  staffReservationMessages: (id: number, after?: number) =>
    apiClient.get<ChatMessage[]>(`/reservations/${id}/messages`, { after }),

  sendStaffReservationMessage: (id: number, body: string) =>
    apiClient.post<ChatMessage>(`/reservations/${id}/messages`, { body }),

  leads: (query: { status?: LeadStatus; page?: number; limit?: number } = {}) =>
    apiClient.get<Page<LeadView>>('/leads', { ...query }),

  updateLead: (id: number, status: LeadStatus) =>
    apiClient.patch<LeadView>(`/leads/${id}`, { status }),
};
