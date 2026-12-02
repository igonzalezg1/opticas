import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export type Params = Record<string, string | number | boolean | undefined | null>;

/**
 * Base de todas las llamadas al API. Regresan promesas; si el API responde con error, rechazan
 * con un `HttpErrorResponse` (ver `apiErrorMessage`). La sesión viaja en una cookie y el cifrado
 * lo pone un interceptor. Cada área tiene su servicio (`core/services/<área>-api.ts`) con las
 * mismas llamadas que la app (`mobile/src/app/core/services/<área>-api.ts`).
 */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);

  private request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    { params, body }: { params?: Params; body?: unknown } = {},
  ): Promise<T> {
    // Sin llaves vacías, para no mandar `?q=` al backend.
    const query: Record<string, string> = {};
    for (const [key, value] of Object.entries(params ?? {})) {
      if (value !== undefined && value !== null && value !== '') query[key] = String(value);
    }
    return firstValueFrom(
      this.http.request<T>(method, `${environment.apiUrl}${path}`, { params: query, body }),
    );
  }

  get<T>(path: string, params?: Params): Promise<T> {
    return this.request<T>('GET', path, { params });
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, { body });
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PATCH', path, { body });
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PUT', path, { body });
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>('DELETE', path);
  }
}

/** Dirección absoluta de una imagen del API (`/api/media/:id`) para usarla en `<img>`. */
export function mediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  const base = environment.apiUrl.replace(/\/api$/, '');
  return `${base}${url}`;
}
