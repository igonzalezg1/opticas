import { Routes } from '@angular/router';
import { INVOICING_ENABLED } from '../core/utils/features';

export const moneyRoutes: Routes = [
  {
    path: 'sales',
    title: 'sales',
    loadComponent: () => import('./sales/sales-list').then((m) => m.SalesListPage),
  },
  {
    path: 'sales/new',
    title: 'newSale',
    loadComponent: () => import('./sales/sale-new').then((m) => m.SaleNewPage),
  },
  {
    path: 'sales/:id',
    title: 'sale',
    loadComponent: () => import('./sales/sale-detail').then((m) => m.SaleDetailPage),
  },
  {
    path: 'lab',
    title: 'lab',
    loadComponent: () => import('./lab/lab-board').then((m) => m.LabBoardPage),
  },
  {
    path: 'lab/:id',
    title: 'labOrder',
    loadComponent: () => import('./lab/lab-detail').then((m) => m.LabDetailPage),
  },
  {
    path: 'cash',
    title: 'cash',
    loadComponent: () => import('./cash/cash-page').then((m) => m.CashPage),
  },
  {
    path: 'cash/sessions/:id',
    title: 'cashSession',
    loadComponent: () => import('./cash/cash-session').then((m) => m.CashSessionPage),
  },
  ...(INVOICING_ENABLED
    ? [
        {
          path: 'invoices',
          title: 'invoices',
          loadComponent: () => import('./invoices/invoices-list').then((m) => m.InvoicesListPage),
        },
        {
          path: 'invoices/:id',
          title: 'invoice',
          loadComponent: () => import('./invoices/invoice-detail').then((m) => m.InvoiceDetailPage),
        },
      ]
    : []),
  {
    path: 'reports',
    title: 'reports',
    loadComponent: () => import('./reports/reports-page').then((m) => m.ReportsPage),
  },
];
