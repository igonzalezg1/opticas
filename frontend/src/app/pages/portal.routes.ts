import { Routes } from '@angular/router';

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
    loadComponent: () =>
      import('./portal/my-reservations/my-reservations').then((m) => m.PortalMyReservationsPage),
  },
];
