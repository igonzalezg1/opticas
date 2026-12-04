import { Routes } from '@angular/router';
import { adminGuard, adminGuestGuard } from '../core/guards/auth-guard';

export const adminRoutes: Routes = [
  {
    path: 'login',
    title: 'adminLogin',
    canActivate: [adminGuestGuard],
    loadComponent: () => import('./login/admin-login').then((m) => m.AdminLoginPage),
  },
  {
    path: '',
    canActivate: [adminGuard],
    loadComponent: () => import('../layouts/admin/admin-layout').then((m) => m.AdminLayout),
    children: [
      {
        path: '',
        title: 'admin',
        pathMatch: 'full',
        loadComponent: () => import('./summary/admin-summary').then((m) => m.AdminSummaryPage),
      },
      {
        path: 'opticas',
        title: 'adminOpticas',
        loadComponent: () => import('./opticas/admin-opticas').then((m) => m.AdminOpticasPage),
      },
      {
        path: 'opticas/:id',
        title: 'adminOptica',
        loadComponent: () =>
          import('./opticas/admin-optica-detail').then((m) => m.AdminOpticaDetailPage),
      },
      {
        path: 'accounts',
        title: 'adminAccounts',
        loadComponent: () => import('./accounts/admin-accounts').then((m) => m.AdminAccountsPage),
      },
      {
        path: 'payments',
        title: 'adminPayments',
        loadComponent: () => import('./payments/admin-payments').then((m) => m.AdminPaymentsPage),
      },
      {
        path: 'customers',
        title: 'adminCustomers',
        loadComponent: () =>
          import('./customers/admin-customers').then((m) => m.AdminCustomersPage),
      },
      {
        path: 'billing',
        title: 'adminBilling',
        loadComponent: () => import('./billing/admin-billing').then((m) => m.AdminBillingPage),
      },
    ],
  },
];
