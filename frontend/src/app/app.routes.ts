import { Routes } from '@angular/router';
import { adminRoutes } from './admin/admin.routes';
import { authGuard, guestGuard } from './core/guards/auth-guard';
import { portalRoutes } from './pages/portal.routes';
import { catalogRoutes } from './panel/catalog.routes';
import { clinicRoutes } from './panel/clinic.routes';
import { moneyRoutes } from './panel/money.routes';
import { settingsRoutes } from './panel/settings.routes';

/**
 * `/` es el portal público: la gente busca ópticas, ve sus lentes y aparta. `/panel` es el
 * sistema de la óptica, con las mismas pantallas que la app; sin sesión solo existen el acceso,
 * el registro y la recuperación. `/admin` es la consola de la plataforma. Cada `title` es una clave de `titles` en `src/app/i18n`.
 */
export const routes: Routes = [
  {
    path: 'panel/login',
    title: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./panel/login/login').then((m) => m.LoginPage),
  },
  {
    path: 'panel/register',
    title: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./panel/register/register').then((m) => m.RegisterPage),
  },
  {
    path: 'panel/verify-email',
    title: 'verifyEmail',
    canActivate: [guestGuard],
    loadComponent: () => import('./panel/verify-email/verify-email').then((m) => m.VerifyEmailPage),
  },
  {
    path: 'panel/forgot-password',
    title: 'forgotPassword',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./panel/forgot-password/forgot-password').then((m) => m.ForgotPasswordPage),
  },
  {
    path: 'panel',
    canActivate: [authGuard],
    loadComponent: () => import('./layouts/panel/panel-layout').then((m) => m.PanelLayout),
    children: [...clinicRoutes, ...catalogRoutes, ...moneyRoutes, ...settingsRoutes],
  },
  { path: 'admin', children: adminRoutes },
  {
    path: '',
    loadComponent: () => import('./layouts/public/public-layout').then((m) => m.PublicLayout),
    children: [
      ...portalRoutes,
      {
        path: 'para-opticas',
        title: 'forOpticas',
        loadComponent: () =>
          import('./pages/for-opticas/for-opticas').then((m) => m.ForOpticasPage),
      },
      {
        path: 'terms',
        title: 'terms',
        loadComponent: () => import('./pages/legal/legal').then((m) => m.TermsPage),
      },
      {
        path: 'privacy',
        title: 'privacy',
        loadComponent: () => import('./pages/legal/legal').then((m) => m.PrivacyPage),
      },
      {
        path: 'patient-notice',
        title: 'patientNotice',
        loadComponent: () => import('./pages/legal/legal').then((m) => m.PatientNoticePage),
      },
      {
        path: '**',
        title: 'notFound',
        loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundPage),
      },
    ],
  },
];
