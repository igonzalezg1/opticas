import { HttpErrorResponse } from '@angular/common/http';
import { t } from '../i18n/i18n';
import { User } from '../models/models';

export function apiErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return t('common.errors.offline');
    if (error.status === 429) return t('common.errors.tooMany');
    if (error.status === 413) return t('common.errors.tooLarge');
    const message: unknown = error.error?.message;
    if (typeof message === 'string') return message;
    // La validación de Nest regresa un arreglo de mensajes.
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  }
  // Errores propios con mensaje listo para mostrar (p. ej. al leer una foto).
  if (error instanceof Error && !(error instanceof HttpErrorResponse) && error.message) {
    return error.message;
  }
  return t('common.errors.unexpected');
}

/** Código estable de un error del API (`WRONG_ORIENTATION`, `PARTIAL_BODY`…), si trae. */
export function apiErrorCode(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) return null;
  const code: unknown = error.error?.code;
  return typeof code === 'string' ? code : null;
}

/** Código HTTP del error; 0 si la petición no llegó al servidor o no es un error del API. */
export function apiErrorStatus(error: unknown): number {
  return error instanceof HttpErrorResponse ? error.status : 0;
}

/** Cuerpo del error del API (p. ej. `{ missing: [...] }` al finalizar una consulta). */
export function apiErrorBody<T = Record<string, unknown>>(error: unknown): T | null {
  return error instanceof HttpErrorResponse ? ((error.error as T) ?? null) : null;
}

/** Nombre de pila para saludar; conserva el título: "Dra. Ana Ruiz" → "Dra. Ana". */
export function firstName(user: User): string {
  const [first, second] = user.name.trim().split(/\s+/);
  return /^(dr|dra)\.?$/i.test(first) && second ? `${first} ${second}` : first;
}

/** Solo se aceptan rutas internas del sistema como destino tras iniciar sesión. */
export function safeReturnUrl(url: string | undefined): string {
  return url && url.startsWith('/panel') && !url.startsWith('/panel/login') ? url : '/panel';
}
