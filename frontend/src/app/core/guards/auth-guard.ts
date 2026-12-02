import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AdminAuth } from '../services/admin-auth';
import { Auth } from '../services/auth';
import { CustomerAuth } from '../services/customer-auth';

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

/** Lo que es del cliente del portal (sus apartados, su perfil): sin cuenta va a entrar. */
export const customerGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(CustomerAuth).isLoggedIn()
    ? true
    : router.createUrlTree(['/cuenta/entrar'], { queryParams: { returnUrl: state.url } });
};

/** Entrar y registrarse en el portal: con sesión se va directo a sus apartados. */
export const customerGuestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(CustomerAuth).isLoggedIn() ? router.createUrlTree(['/mis-apartados']) : true;
};

/** La consola de la plataforma es solo del administrador. */
export const adminGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(AdminAuth).isLoggedIn()
    ? true
    : router.createUrlTree(['/admin/login'], { queryParams: { returnUrl: state.url } });
};

export const adminGuestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(AdminAuth).isLoggedIn() ? router.createUrlTree(['/admin']) : true;
};
