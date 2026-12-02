import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

/**
 * A quién pertenece la sesión de una petición: el personal de la óptica (`panel`), el cliente del
 * portal (`portal`) o el administrador de la plataforma (`admin`). Cada una tiene su cookie, así
 * que pueden estar abiertas a la vez en el mismo navegador.
 */
export type SessionKind = 'panel' | 'portal' | 'admin';

export const SESSION_KIND = new HttpContextToken<SessionKind>(() => 'panel');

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
  private kind: SessionKind = 'panel';

  /** El mismo cliente, pero con la sesión de otro tipo de usuario. */
  withSession(kind: SessionKind): ApiClient {
    const client = Object.create(this) as ApiClient;
    client.kind = kind;
    return client;
  }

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
      this.http.request<T>(method, `${environment.apiUrl}${path}`, {
        params: query,
        body,
        context: new HttpContext().set(SESSION_KIND, this.kind),
      }),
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
