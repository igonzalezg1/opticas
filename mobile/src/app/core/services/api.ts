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
import { apiClient } from './api-client';

/** La app recibe el token en el cuerpo de la respuesta; la web lo recibe en una cookie. */
export type SessionResponse = AuthResponse & { accessToken: string };

export type SessionVerifyResponse =
  | SessionResponse
  | Extract<VerifyResponse, { pendingApproval: true }>;

/** Cuenta, óptica, sucursales, personal, imágenes y plan: lo que comparten todas las áreas. */
export const api = {
  login: (email: string, password: string, remember: boolean) =>
    apiClient.post<SessionResponse>('/auth/login', { email, password, remember }),

  me: () => apiClient.get<User>('/auth/me'),

  logout: () => apiClient.post<null>('/auth/logout'),

  register: (payload: RegisterPayload) =>
    apiClient.post<RegisterResponse>('/auth/register', payload),

  joinInfo: (code: string) => apiClient.get<JoinInfo>('/auth/join-info', { code }),

  verifyEmail: (email: string, code: string, remember: boolean) =>
    apiClient.post<SessionVerifyResponse>('/auth/verify-email', { email, code, remember }),

  resendVerification: (email: string) =>
    apiClient.post<null>('/auth/resend-verification', { email }),

  /** Manda el código por correo; responde igual aunque el correo no tenga cuenta. */
  forgotPassword: (email: string) => apiClient.post<null>('/auth/forgot-password', { email }),

  /** Pone la contraseña con el código de recuperación o de invitación. */
  resetPassword: (email: string, code: string, password: string) =>
    apiClient.post<null>('/auth/reset-password', { email, code, password }),

  updateProfile: (changes: {
    name?: string;
    phone?: string | null;
    currentPassword?: string;
    password?: string;
  }) => apiClient.patch<User>('/users/me', changes),

  /** Boleto para bajar la copia de datos de la óptica (`/export/download?ticket=`). Solo el dueño. */
  requestExport: () => apiClient.post<{ ticket: string; expiresIn: number }>('/export', {}),

  /** Elimina la cuenta propia; si era el único dueño, cierra la óptica. */
  deleteAccount: (password: string) =>
    apiClient.post<{ closedOptica: boolean }>('/users/me/delete', { password }),

  states: () => apiClient.get<MexicoState[]>('/catalogs/states'),
  postalCode: (postalCode: string) =>
    apiClient.get<PostalCodeInfo>(`/catalogs/postal-codes/${postalCode}`),

  optica: () => apiClient.get<Optica>('/optica'),

  updateOptica: (changes: OpticaProfileChanges) => apiClient.patch<Optica>('/optica', changes),

  regenerateJoinCode: () => apiClient.post<Optica>('/optica/join-code'),

  branches: () => apiClient.get<Branch[]>('/branches'),

  createBranch: (payload: BranchPayload & { name: string }) =>
    apiClient.post<Branch>('/branches', payload),

  updateBranch: (id: number, payload: BranchPayload) =>
    apiClient.patch<Branch>(`/branches/${id}`, payload),

  /** Nombres del personal para selectores; lo ve todo el personal. */
  staffOptions: () => apiClient.get<StaffOption[]>('/staff-options'),

  staff: () => apiClient.get<StaffMember[]>('/optica/staff'),

  createStaff: (payload: StaffPayload & { name: string; email: string }) =>
    apiClient.post<StaffMember & { inviteSent: boolean }>('/optica/staff', payload),

  updateStaff: (id: number, payload: StaffPayload) =>
    apiClient.patch<StaffMember>(`/optica/staff/${id}`, payload),

  approveStaff: (id: number) => apiClient.post<StaffMember>(`/optica/staff/${id}/approve`),

  rejectStaff: (id: number) => apiClient.delete<null>(`/optica/staff/${id}`),

  inviteStaff: (id: number) =>
    apiClient.post<{ inviteSent: boolean }>(`/optica/staff/${id}/invite`),

  /** `data` es la imagen en base64 (con o sin prefijo `data:`). */
  uploadImage: (data: string) => apiClient.post<StoredImage>('/media', { data }),

  /** Foto para el probador virtual; el API la revisa y responde 400 con los motivos si no sirve. */
  uploadTryOnImage: (data: string, view: TryOnView) =>
    apiClient.post<TryOnImage>('/media/try-on', { data, view }),

  plans: () => apiClient.get<PlanCatalog>('/billing/plans'),

  billing: () => apiClient.get<BillingStatus>('/billing'),

  /** `tokenId` lo genera el formulario de la tarjeta; la tarjeta nunca pasa por el API. */
  subscribe: (body: { plan: PlanKey; interval: BillingInterval; tokenId: string }) =>
    apiClient.post<BillingStatus>('/billing/subscribe', body),

  changePlan: (body: { plan: PlanKey; interval: BillingInterval }) =>
    apiClient.post<BillingStatus>('/billing/change', body),

  updateCard: (tokenId: string) => apiClient.post<BillingStatus>('/billing/card', { tokenId }),

  cancelSubscription: () => apiClient.post<BillingStatus>('/billing/cancel'),
};
