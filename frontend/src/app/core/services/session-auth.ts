import { computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthResponse, User, VerifyResponse } from '../models/models';
import { ApiClient, SessionKind } from './api-client';

/**
 * Sesión de un tipo de usuario. El token vive en una cookie HttpOnly propia de ese tipo, que la
 * página no puede leer; aquí solo se recuerda que puede haber sesión y quién es.
 */
export abstract class SessionAuth {
  protected readonly client: ApiClient;
  private readonly router = inject(Router);

  private readonly currentUser = signal<User | null>(null);
  readonly user = this.currentUser.asReadonly();
  readonly isLoggedIn = computed(() => this.currentUser() !== null);

  protected constructor(
    readonly kind: SessionKind,
    /** A dónde se manda al cerrar sesión o cuando la cookie deja de servir. */
    readonly loginUrl: string,
    private readonly storagePrefix: string,
  ) {
    this.client = inject(ApiClient).withSession(kind);
  }

  private get sessionKey(): string {
    return `${this.storagePrefix}.session`;
  }

  private get emailKey(): string {
    return `${this.storagePrefix}.lastEmail`;
  }

  /** Correo de la última vez que se marcó "Recuérdame", para llenarlo en el acceso. */
  get lastEmail(): string | null {
    return localStorage.getItem(this.emailKey);
  }

  /** Recupera la sesión guardada; se llama una vez antes de la primera navegación. */
  async restore(): Promise<void> {
    if (!localStorage.getItem(this.sessionKey)) return;
    try {
      this.currentUser.set(await this.client.get<User>('/auth/me'));
    } catch {
      // Cookie vencida o servidor caído: se continúa sin sesión.
    }
  }

  async login(email: string, password: string, remember: boolean): Promise<User> {
    const response = await this.client.post<AuthResponse>('/auth/login', {
      email,
      password,
      remember,
    });
    return this.startSession(response, remember);
  }

  /** Confirma el correo con el código; si la cuenta ya puede entrar, abre su sesión. */
  async verifyEmail(email: string, code: string, remember: boolean): Promise<VerifyResponse> {
    const response = await this.client.post<VerifyResponse>('/auth/verify-email', {
      email,
      code,
      remember,
    });
    if ('user' in response) this.startSession(response, remember);
    return response;
  }

  /** Abre la sesión con una respuesta que ya dejó la cookie. */
  startSession(response: AuthResponse, remember: boolean): User {
    localStorage.setItem(this.sessionKey, '1');
    if (remember) localStorage.setItem(this.emailKey, response.user.email);
    else localStorage.removeItem(this.emailKey);
    this.currentUser.set(response.user);
    return response.user;
  }

  setUser(user: User): void {
    this.currentUser.set(user);
  }

  /** Olvida la sesión sin navegar; lo usa el interceptor cuando la cookie deja de servir. */
  clear(): void {
    localStorage.removeItem(this.sessionKey);
    this.currentUser.set(null);
  }

  logout(): void {
    this.client.post<null>('/auth/logout').catch(() => undefined);
    this.clear();
    void this.router.navigateByUrl(this.loginUrl);
  }
}
