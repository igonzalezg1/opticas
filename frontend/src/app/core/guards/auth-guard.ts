import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../services/auth';

/** El sistema (`/panel`) es solo para el personal con sesión. */
export const authGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(Auth).isLoggedIn()
    ? true
    : router.createUrlTree(['/panel/login'], { queryParams: { returnUrl: state.url } });
};

/** Acceso, registro y recuperación: con sesión se va directo al sistema. */
export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(Auth).isLoggedIn() ? router.createUrlTree(['/panel']) : true;
};

/** Configuración de la óptica: solo su dueño. Los demás regresan al inicio del sistema. */
export const ownerGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(Auth).user()?.role === 'owner' ? true : router.createUrlTree(['/panel']);
};
