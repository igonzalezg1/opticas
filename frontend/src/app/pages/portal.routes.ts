import { Routes } from '@angular/router';
import { customerGuard, customerGuestGuard } from '../core/guards/auth-guard';

export const portalRoutes: Routes = [
  {
    path: '',
    title: 'home',
    pathMatch: 'full',
    loadComponent: () => import('./portal/home/home').then((m) => m.PortalHomePage),
  },
  {
    path: 'lentes',
    title: 'product',
    loadComponent: () => import('./portal/catalog/catalog').then((m) => m.PortalCatalogPage),
  },
  {
    path: 'lentes/:id',
    title: 'product',
    loadComponent: () => import('./portal/product/product').then((m) => m.PortalProductPage),
  },
  {
    path: 'probador',
    title: 'tryOn',
    loadComponent: () => import('./portal/try-on/try-on').then((m) => m.PortalTryOnPage),
  },
  {
    path: 'opticas',
    title: 'opticas',
    loadComponent: () => import('./portal/opticas/opticas').then((m) => m.PortalOpticasPage),
  },
  {
    path: 'opticas/:slug',
    title: 'optica',
    loadComponent: () => import('./portal/optica/optica').then((m) => m.PortalOpticaPage),
  },
  {
    path: 'mis-apartados',
    title: 'myReservations',
    canActivate: [customerGuard],
    loadComponent: () =>
      import('./portal/my-reservations/my-reservations').then((m) => m.PortalMyReservationsPage),
  },
  {
    path: 'cuenta/registro',
    title: 'customerRegister',
    canActivate: [customerGuestGuard],
    loadComponent: () => import('./account/register/register').then((m) => m.AccountRegisterPage),
  },
  {
    path: 'cuenta/verificar',
    title: 'customerVerify',
    canActivate: [customerGuestGuard],
    loadComponent: () => import('./account/verify/verify').then((m) => m.AccountVerifyPage),
  },
  {
    path: 'cuenta/entrar',
    title: 'customerLogin',
    canActivate: [customerGuestGuard],
    loadComponent: () => import('./account/login/login').then((m) => m.AccountLoginPage),
  },
  {
    path: 'cuenta/recuperar',
    title: 'customerForgot',
    canActivate: [customerGuestGuard],
    loadComponent: () => import('./account/forgot/forgot').then((m) => m.AccountForgotPage),
  },
  {
    path: 'cuenta/perfil',
    title: 'customerProfile',
    canActivate: [customerGuard],
    loadComponent: () => import('./account/profile/profile').then((m) => m.AccountProfilePage),
  },
];
