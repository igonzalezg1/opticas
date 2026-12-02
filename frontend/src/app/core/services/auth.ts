import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthResponse, User } from '../models/models';
import { Api } from './api';

// Solo avisa que puede haber sesión, para no preguntarle al API en cada visita a la landing.
const SESSION_KEY = 'nitido.session';
const EMAIL_KEY = 'nitido.lastEmail';
const LEGACY_TOKEN_KEY = 'nitido.token';

/**
 * Sesión del personal de la óptica. El token vive en una cookie HttpOnly que pone el API y que
 * la página no puede leer. Con "Recuérdame" la cookie dura lo que el token; sin él se pierde al
 * cerrar el navegador.
 */
@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  private readonly currentUser = signal<User | null>(null);
  readonly user = this.currentUser.asReadonly();
  readonly isLoggedIn = computed(() => this.currentUser() !== null);

  /** Correo de la última vez que se marcó "Recuérdame", para llenarlo en el acceso. */
  get lastEmail(): string | null {
    return localStorage.getItem(EMAIL_KEY);
  }

  /** Recupera la sesión guardada; se llama una vez antes de la primera navegación. */
  async restore(): Promise<void> {
    sessionStorage.removeItem(LEGACY_TOKEN_KEY);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    if (!localStorage.getItem(SESSION_KEY)) return;
    try {
      this.currentUser.set(await this.api.me());
    } catch {
      // Cookie vencida o servidor caído: se continúa sin sesión.
    }
  }

  async login(email: string, password: string, remember: boolean): Promise<User> {
    return this.startSession(await this.api.login(email, password, remember), remember);
  }

  /** Abre la sesión con una respuesta que ya dejó la cookie (p. ej. al verificar el correo). */
  startSession(response: AuthResponse, remember: boolean): User {
    localStorage.setItem(SESSION_KEY, '1');
    if (remember) localStorage.setItem(EMAIL_KEY, response.user.email);
    else localStorage.removeItem(EMAIL_KEY);
    this.currentUser.set(response.user);
    return response.user;
  }

  setUser(user: User): void {
    this.currentUser.set(user);
  }

  /** Olvida la sesión sin navegar; lo usa el interceptor cuando la cookie deja de servir. */
  clear(): void {
    localStorage.removeItem(SESSION_KEY);
    this.currentUser.set(null);
  }

  logout(): void {
    this.api.logout().catch(() => undefined);
    this.clear();
    void this.router.navigateByUrl('/panel/login');
  }
}
