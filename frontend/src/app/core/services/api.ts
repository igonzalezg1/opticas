import { inject, Injectable } from '@angular/core';
import {
  AuthResponse,
  BillingInterval,
  BillingStatus,
  Branch,
  BranchPayload,
  MexicoState,
  PostalCodeInfo,
  Optica,
  OpticaProfileChanges,
  PlanCatalog,
  PlanKey,
  JoinInfo,
  RegisterPayload,
  RegisterResponse,
  StaffMember,
  StaffOption,
  StaffPayload,
  StoredImage,
  User,
  VerifyResponse,
} from '../models/models';
import { TryOnImage, TryOnView } from '../models/catalog';
import { ApiClient } from './api-client';

/** Cuenta, óptica, sucursales, personal, imágenes y plan: lo que comparten todas las áreas. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly client = inject(ApiClient);

  readonly login = (email: string, password: string, remember: boolean) =>
    this.client.post<AuthResponse>('/auth/login', { email, password, remember });

  readonly me = () => this.client.get<User>('/auth/me');

  readonly logout = () => this.client.post<null>('/auth/logout');

  readonly register = (payload: RegisterPayload) =>
    this.client.post<RegisterResponse>('/auth/register', payload);

  readonly joinInfo = (code: string) => this.client.get<JoinInfo>('/auth/join-info', { code });

  readonly verifyEmail = (email: string, code: string, remember: boolean) =>
    this.client.post<VerifyResponse>('/auth/verify-email', { email, code, remember });

  readonly resendVerification = (email: string) =>
    this.client.post<null>('/auth/resend-verification', { email });

  /** Manda el código por correo; responde igual aunque el correo no tenga cuenta. */
  readonly forgotPassword = (email: string) =>
    this.client.post<null>('/auth/forgot-password', { email });

  /** Pone la contraseña con el código de recuperación o de invitación. */
  readonly resetPassword = (email: string, code: string, password: string) =>
    this.client.post<null>('/auth/reset-password', { email, code, password });

  readonly updateProfile = (changes: {
    name?: string;
    phone?: string | null;
    currentPassword?: string;
    password?: string;
  }) => this.client.patch<User>('/users/me', changes);

  /** Boleto para bajar la copia de datos de la óptica (`/export/download?ticket=`). Solo el dueño. */
  readonly requestExport = () =>
    this.client.post<{ ticket: string; expiresIn: number }>('/export', {});

  /** Elimina la cuenta propia; si era el único dueño, cierra la óptica. */
  readonly deleteAccount = (password: string) =>
    this.client.post<{ closedOptica: boolean }>('/users/me/delete', { password });

  readonly states = () => this.client.get<MexicoState[]>('/catalogs/states');
  readonly postalCode = (postalCode: string) =>
    this.client.get<PostalCodeInfo>(`/catalogs/postal-codes/${postalCode}`);

  readonly optica = () => this.client.get<Optica>('/optica');

  readonly updateOptica = (changes: OpticaProfileChanges) =>
    this.client.patch<Optica>('/optica', changes);

  readonly regenerateJoinCode = () => this.client.post<Optica>('/optica/join-code');

  readonly branches = () => this.client.get<Branch[]>('/branches');

  readonly createBranch = (payload: BranchPayload & { name: string }) =>
    this.client.post<Branch>('/branches', payload);

  readonly updateBranch = (id: number, payload: BranchPayload) =>
    this.client.patch<Branch>(`/branches/${id}`, payload);

  /** Nombres del personal para selectores; lo ve todo el personal. */
  readonly staffOptions = () => this.client.get<StaffOption[]>('/staff-options');

  readonly staff = () => this.client.get<StaffMember[]>('/optica/staff');

  readonly createStaff = (payload: StaffPayload & { name: string; email: string }) =>
    this.client.post<StaffMember & { inviteSent: boolean }>('/optica/staff', payload);

  readonly updateStaff = (id: number, payload: StaffPayload) =>
    this.client.patch<StaffMember>(`/optica/staff/${id}`, payload);

  readonly approveStaff = (id: number) =>
    this.client.post<StaffMember>(`/optica/staff/${id}/approve`);

  readonly rejectStaff = (id: number) => this.client.delete<null>(`/optica/staff/${id}`);

  readonly inviteStaff = (id: number) =>
    this.client.post<{ inviteSent: boolean }>(`/optica/staff/${id}/invite`);

  /** `data` es la imagen en base64 (con o sin prefijo `data:`). */
  readonly uploadImage = (data: string) => this.client.post<StoredImage>('/media', { data });

  /** Foto para el probador virtual; el API la revisa y responde 400 con los motivos si no sirve. */
  readonly uploadTryOnImage = (data: string, view: TryOnView) =>
    this.client.post<TryOnImage>('/media/try-on', { data, view });

  readonly plans = () => this.client.get<PlanCatalog>('/billing/plans');

  readonly billing = () => this.client.get<BillingStatus>('/billing');

  /** `tokenId` lo genera el formulario de la tarjeta; la tarjeta nunca pasa por el API. */
  readonly subscribe = (body: { plan: PlanKey; interval: BillingInterval; tokenId: string }) =>
    this.client.post<BillingStatus>('/billing/subscribe', body);

  readonly changePlan = (body: { plan: PlanKey; interval: BillingInterval }) =>
    this.client.post<BillingStatus>('/billing/change', body);

  readonly updateCard = (tokenId: string) =>
    this.client.post<BillingStatus>('/billing/card', { tokenId });

  readonly cancelSubscription = () => this.client.post<BillingStatus>('/billing/cancel');
}
