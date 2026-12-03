import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  provideRouter,
  TitleStrategy,
  UrlSerializer,
  withComponentInputBinding,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import { routes } from './app.routes';
import { PageTitle } from './core/i18n/page-title';
import { Theme } from './core/theme/theme';
import { authInterceptor } from './core/interceptors/auth-interceptor';
import { payloadCryptoInterceptor } from './core/interceptors/payload-crypto-interceptor';
import { AdminAuth } from './core/services/admin-auth';
import { Auth } from './core/services/auth';
import { CustomerAuth } from './core/services/customer-auth';
import { SealedUrlSerializer } from './core/services/sealed-url-serializer';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([authInterceptor, payloadCryptoInterceptor])),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
      withViewTransitions(),
    ),
    { provide: TitleStrategy, useExisting: PageTitle },
    { provide: UrlSerializer, useClass: SealedUrlSerializer },
    // Se crea antes del primer pintado para que la página no parpadee en el modo equivocado.
    provideAppInitializer(() => void inject(Theme)),
    // La sesión se recupera antes de la primera navegación para que los guards ya la conozcan.
    provideAppInitializer(() =>
      Promise.all([
        inject(Auth).restore(),
        inject(CustomerAuth).restore(),
        inject(AdminAuth).restore(),
      ]),
    ),
  ],
};
