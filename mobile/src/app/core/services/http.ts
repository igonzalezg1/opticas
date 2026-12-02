import { environment } from '../../../environments/environment';
import { API_URL } from '../utils/api-url';
import { ApiError } from './api-error';
import { notifySubscriptionRequired } from './subscription-gate';
import { createPayloadSession, PAYLOAD_HEADER } from './payload-crypto';
import { session } from './session';

export type Params = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  params?: Params;
  body?: unknown;
}

/** Quita las llaves vacías para no mandar `?style=` al backend. */
function queryOf(params: Params = {}): Record<string, string> | null {
  const entries = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => [key, String(value)]);
  return entries.length ? Object.fromEntries(entries) : null;
}

export async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  { params, body }: RequestOptions = {}
): Promise<T> {
  const token = session.token;
  // Query (→ `?_q=...`), body (→ `{ _p }`) y respuesta viajan cifrados. Los FormData (imágenes y
  // documentos) van tal cual; su query y su respuesta sí van cifrados.
  const payload = createPayloadSession(environment.payloadPublicKey);
  const query = queryOf(params);
  const isForm = body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    [PAYLOAD_HEADER]: payload.publicKey,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  // En un FormData el `Content-Type` lo pone fetch, con su separador.
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  const search = query ? `?_q=${payload.seal(query)}` : '';
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}${search}`, {
      method,
      headers,
      body:
        body === undefined ? undefined : isForm ? body : JSON.stringify({ _p: payload.seal(body) }),
    });
  } catch {
    throw new ApiError(0);
  }

  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? payload.open(JSON.parse(text)) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    if (response.status === 401 && token) session.expire();
    if (response.status === 402) notifySubscriptionRequired(data);
    throw new ApiError(response.status, data);
  }
  return data as T;
}
