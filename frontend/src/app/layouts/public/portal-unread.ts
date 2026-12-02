import { inject, Injectable, signal } from '@angular/core';
import { CustomerAuth } from '../../core/services/customer-auth';
import { PortalApi } from '../../core/services/portal-api';
import { sumUnread } from '../../core/utils/portal';

/** Mensajes sin leer de la óptica en todos los apartados del cliente, para el encabezado. */
@Injectable({ providedIn: 'root' })
export class PortalUnread {
  private readonly api = inject(PortalApi);
  private readonly auth = inject(CustomerAuth);

  readonly count = signal(0);

  set(total: number): void {
    this.count.set(total);
  }

  async refresh(): Promise<void> {
    if (!this.auth.isLoggedIn()) {
      this.count.set(0);
      return;
    }
    try {
      this.count.set(sumUnread(await this.api.myReservations()));
    } catch {
      // El indicador es accesorio: si falla se queda como estaba.
    }
  }
}
