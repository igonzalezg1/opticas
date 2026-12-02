import { API_URL } from '../utils/api-url';
import { Params, request } from './http';

export type { Params };

/**
 * Base de todas las llamadas al API. Regresan promesas; si el API responde con error, rechazan
 * con un `ApiError` (ver `apiErrorMessage`). El token viaja en `Authorization` y el cifrado lo
 * pone `request`. Cada área tiene su servicio (`core/services/<área>-api.ts`) con las mismas
 * llamadas que la web (`frontend/src/app/core/services/<área>-api.ts`).
 */
export const apiClient = {
  get: <T>(path: string, params?: Params) => request<T>('GET', path, { params }),

  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body }),

  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),

  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),

  delete: <T>(path: string) => request<T>('DELETE', path),
};

/** Dirección absoluta de una imagen del API (`/api/media/:id`) para usarla en `<Image>`. */
export function mediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  return `${API_URL.replace(/\/api$/, '')}${url}`;
}
