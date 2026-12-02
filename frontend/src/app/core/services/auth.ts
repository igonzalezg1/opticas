import { Injectable } from '@angular/core';
import { SessionAuth } from './session-auth';

/** Sesión del personal de la óptica (`/panel`). */
@Injectable({ providedIn: 'root' })
export class Auth extends SessionAuth {
  constructor() {
    super('panel', '/panel/login', 'nitido');
  }
}
