import { Linking } from 'react-native';
import { environment } from '../../../environments/environment';
import { t } from '../i18n/i18n';
import { User } from '../models/models';
import { ApiError } from '../services/api-error';

export function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t('common.errors.offline');
    if (error.status === 429) return t('common.errors.tooMany');
    if (error.status === 413) return t('common.errors.tooLarge');
    const message = (error.body as { message?: unknown } | null)?.message;
    if (typeof message === 'string') return message;
    // La validación de Nest regresa un arreglo de mensajes.
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  }
  return t('common.errors.unexpected');
}

/** Código estable de un error del API (`WRONG_ORIENTATION`, `PARTIAL_BODY`…), si trae. */
export function apiErrorCode(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const code = (error.body as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : null;
}

/** Nombre de pila para saludar; conserva el título: "Dra. Ana Ruiz" → "Dra. Ana". */
export function firstName(user: User): string {
  const [first, second] = user.name.trim().split(/\s+/);
  return /^(dr|dra)\.?$/i.test(first) && second ? `${first} ${second}` : first;
}

/** Código HTTP del error; 0 si la petición no llegó al servidor o no es un error del API. */
export function apiErrorStatus(error: unknown): number {
  return error instanceof ApiError ? error.status : 0;
}

/** Cuerpo del error del API (p. ej. `{ missing: [...] }`). */
export function apiErrorBody<T = Record<string, unknown>>(error: unknown): T | null {
  return error instanceof ApiError ? (error.body as T) ?? null : null;
}

/** Los textos legales viven en la web; la app los abre en el navegador. */
export function openLegalPage(page: 'terms' | 'privacy' | 'patient-notice'): void {
  Linking.openURL(`${environment.webUrl}/${page}`).catch(() => undefined);
}
