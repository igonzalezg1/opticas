import { Routes } from '@angular/router';

export const catalogRoutes: Routes = [
  {
    path: 'inventory',
    title: 'inventory',
    loadComponent: () => import('./inventory/inventory-list').then((m) => m.InventoryListPage),
  },
  {
    path: 'inventory/new',
    title: 'newProduct',
    loadComponent: () => import('./inventory/product-form').then((m) => m.ProductFormPage),
  },
  {
    path: 'inventory/movements',
    title: 'movements',
    loadComponent: () => import('./inventory/movements').then((m) => m.InventoryMovementsPage),
  },
  {
    path: 'inventory/:id',
    title: 'product_',
    loadComponent: () => import('./inventory/product-form').then((m) => m.ProductFormPage),
  },
  {
    path: 'reservations',
    title: 'reservations',
    loadComponent: () =>
      import('./reservations/reservations-inbox').then((m) => m.ReservationsInboxPage),
  },
  {
    path: 'reservations/:id',
    title: 'reservation',
    loadComponent: () =>
      import('./reservations/reservation-detail').then((m) => m.ReservationDetailPage),
  },
  {
    path: 'leads',
    title: 'leads',
    loadComponent: () => import('./leads/leads').then((m) => m.LeadsPage),
  },
];
