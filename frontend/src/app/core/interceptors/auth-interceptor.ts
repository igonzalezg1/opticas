import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { t } from '../i18n/i18n';
import { Auth } from '../services/auth';
import { Toasts } from '../services/toast';

let lastSubscriptionNotice = 0;

/**
 * Marca cada petición como de esta web (sin `X-Session` el API ignora la cookie de sesión) y
 * atiende dos respuestas: 401 (la sesión ya no sirve: se cierra y se manda al acceso) y 402
 * `SUBSCRIPTION_REQUIRED` (terminó la prueba o el plan: se avisa una vez y se lleva a elegir
 * plan).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const router = inject(Router);
  const toasts = inject(Toasts);
  if (!req.url.startsWith(`${environment.apiUrl}/`)) return next(req);

  return next(req.clone({ setHeaders: { 'X-Session': 'panel' } })).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 401) {
          const hadSession = auth.isLoggedIn();
          auth.clear();
          if (hadSession && router.url.startsWith('/panel')) {
            toasts.info(t('core.session.expired'));
            void router.navigate(['/panel/login'], { queryParams: { returnUrl: router.url } });
          }
        }
        if (
          error.status === 402 &&
          error.error?.code === 'SUBSCRIPTION_REQUIRED' &&
          Date.now() - lastSubscriptionNotice > 5000
        ) {
          lastSubscriptionNotice = Date.now();
          const message: unknown = error.error?.message;
          toasts.error(typeof message === 'string' ? message : t('core.session.choosePlan'));
          if (!router.url.startsWith('/panel/billing')) void router.navigateByUrl('/panel/billing');
        }
      }
      return throwError(() => error);
    }),
  );
};
