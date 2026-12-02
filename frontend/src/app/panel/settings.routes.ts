import { Routes } from '@angular/router';
import { ownerGuard } from '../core/guards/auth-guard';

/** Lo de la cuenta y la configuración de la óptica (sucursales, personal, plan). */
export const settingsRoutes: Routes = [
  {
    path: 'more',
    title: 'more',
    loadComponent: () => import('./more/more').then((m) => m.MorePage),
  },
  {
    path: 'account',
    title: 'account',
    loadComponent: () => import('./account/account').then((m) => m.AccountPage),
  },
  {
    path: 'settings/optica',
    title: 'opticaProfile',
    canActivate: [ownerGuard],
    loadComponent: () => import('./settings/optica-profile').then((m) => m.OpticaProfilePage),
  },
  {
    path: 'settings/branches',
    title: 'branches',
    canActivate: [ownerGuard],
    loadComponent: () => import('./settings/branches').then((m) => m.BranchesPage),
  },
  {
    path: 'settings/staff',
    title: 'staff',
    canActivate: [ownerGuard],
    loadComponent: () => import('./settings/staff').then((m) => m.StaffPage),
  },
  {
    path: 'billing',
    title: 'billing',
    canActivate: [ownerGuard],
    loadComponent: () => import('./billing/billing').then((m) => m.BillingPage),
  },
];
