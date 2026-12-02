import { Injectable, signal } from '@angular/core';
import { newPhoneSession, parsePhoneSession, PhoneSession } from '../../../core/utils/portal';

const KEY = 'nitido.phoneSession';

/** Teléfono verificado de quien aparta; vive en `sessionStorage` mientras el token sea válido. */
@Injectable({ providedIn: 'root' })
export class PhoneSessionStore {
  private readonly current = signal<PhoneSession | null>(this.read());

  /** La sesión vigente, o `null` si no hay o ya venció. */
  get(): PhoneSession | null {
    const session = this.current();
    if (session && session.expiresAt <= Date.now()) {
      this.clear();
      return null;
    }
    return session;
  }

  save(phone: string, token: string): PhoneSession {
    const session = newPhoneSession(phone, token, Date.now());
    this.current.set(session);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(session));
    } catch {
      // Sin almacenamiento: la sesión vale solo en esta pestaña abierta.
    }
    return session;
  }

  clear(): void {
    this.current.set(null);
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // Nada que borrar.
    }
  }

  private read(): PhoneSession | null {
    try {
      return parsePhoneSession(sessionStorage.getItem(KEY), Date.now());
    } catch {
      return null;
    }
  }
}
