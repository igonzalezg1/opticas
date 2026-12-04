import { Injectable } from '@angular/core';
import { RegisterResponse, User } from '../models/models';
import { SessionAuth } from './session-auth';

export interface CustomerRegistration {
  name: string;
  email: string;
  password: string;
  /** 10 dígitos; la óptica lo usa para avisarle de su apartado. */
  phone: string;
  acceptTerms: boolean;
}

/** Sesión del cliente del portal: quien busca lentes, aparta y platica con la óptica. */
@Injectable({ providedIn: 'root' })
export class CustomerAuth extends SessionAuth {
  constructor() {
    super('portal', '/cuenta/entrar', 'nitido.portal');
  }

  readonly register = (payload: CustomerRegistration) =>
    this.client.post<RegisterResponse>('/auth/register', { mode: 'customer', ...payload });

  readonly resendVerification = (email: string) =>
    this.client.post<null>('/auth/resend-verification', { email });

  readonly forgotPassword = (email: string) =>
    this.client.post<null>('/auth/forgot-password', { email });

  readonly resetPassword = (email: string, code: string, password: string) =>
    this.client.post<null>('/auth/reset-password', { email, code, password });

  readonly deleteAccount = (password: string) =>
    this.client.post<{ closedOptica: boolean }>('/users/me/delete', { password });

  async updateProfile(changes: {
    name?: string;
    phone?: string | null;
    currentPassword?: string;
    password?: string;
  }): Promise<User> {
    const user = await this.client.patch<User>('/users/me', changes);
    this.setUser(user);
    return user;
  }
}
