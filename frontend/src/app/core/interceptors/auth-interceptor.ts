import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { t } from '../i18n/i18n';
import { AdminAuth } from '../services/admin-auth';
import { SESSION_KIND, SessionKind } from '../services/api-client';
import { Auth } from '../services/auth';
import { CustomerAuth } from '../services/customer-auth';
import { SessionAuth } from '../services/session-auth';
import { Toasts } from '../services/toast';

let lastSubscriptionNotice = 0;

/** Rutas donde un 401 debe mandar al acceso de esa sesión; fuera de ellas solo se olvida. */
const AREAS: Record<SessionKind, string[]> = {
  panel: ['/panel'],
  portal: ['/mis-apartados', '/cuenta/perfil'],
  admin: ['/admin'],
};

/**
 * Marca cada petición con el tipo de sesión que usa (sin `X-Session` el API ignora la cookie) y
 * atiende dos respuestas: 401 (la sesión ya no sirve: se cierra y se manda a su acceso) y 402
 * `SUBSCRIPTION_REQUIRED` (terminó la prueba o el plan de la óptica: se avisa una vez y se lleva
 * a elegir plan).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(`${environment.apiUrl}/`)) return next(req);
  const kind = req.context.get(SESSION_KIND);
  const sessions: Record<SessionKind, SessionAuth> = {
    panel: inject(Auth),
    portal: inject(CustomerAuth),
    admin: inject(AdminAuth),
  };
  const auth = sessions[kind];
  const router = inject(Router);
  const toasts = inject(Toasts);

  return next(req.clone({ setHeaders: { 'X-Session': kind } })).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 401) {
          const hadSession = auth.isLoggedIn();
          auth.clear();
          const inArea = AREAS[kind].some((path) => router.url.startsWith(path));
          if (hadSession && inArea && !router.url.startsWith(auth.loginUrl)) {
            toasts.info(t('core.session.expired'));
            void router.navigate([auth.loginUrl], { queryParams: { returnUrl: router.url } });
          }
        }
        if (
          kind === 'panel' &&
          error.status === 402 &&
          error.error?.code === 'SUBSCRIPTION_REQUIRED' &&
          Date.now() - lastSubscriptionNotice > 5000
        ) {
          lastSubscriptionNotice = Date.now();
          const message: unknown = error.error?.message;
          toasts.error(typeof message === 'string' ? message : t('core.session.choosePlan'));
          if (auth.user()?.role === 'owner' && !router.url.startsWith('/panel/billing'))
            void router.navigateByUrl('/panel/billing');
        }
      }
      return throwError(() => error);
    }),
  );
};
