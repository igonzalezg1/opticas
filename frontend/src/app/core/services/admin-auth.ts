import { Injectable } from '@angular/core';
import { SessionAuth } from './session-auth';

/** Sesión del administrador de la plataforma (`/admin`). */
@Injectable({ providedIn: 'root' })
export class AdminAuth extends SessionAuth {
  constructor() {
    super('admin', '/admin/login', 'nitido.admin');
  }
}
