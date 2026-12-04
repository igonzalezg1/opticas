import { environment } from '../../../environments/environment';
import { API_URL } from '../utils/api-url';
import { ApiError } from './api-error';
import { notifySubscriptionRequired } from './subscription-gate';
import { createPayloadSession, PAYLOAD_ACCEPT_HEADERS, PAYLOAD_HEADER } from './payload-crypto';
import { bytesToBase64 } from '../utils/base64';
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
    ...PAYLOAD_ACCEPT_HEADERS,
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

  const data = await readBody(response, payload);
  if (!response.ok) return fail(response.status, data, token);
  return data as T;
}

type PayloadSession = ReturnType<typeof createPayloadSession>;

async function readBody(response: Response, payload: PayloadSession): Promise<unknown> {
  const text = await response.text();
  try {
    return text ? payload.open(JSON.parse(text)) : null;
  } catch {
    return text;
  }
}

function fail(status: number, data: unknown, token: string | null): never {
  if (status === 401 && token) session.expire();
  if (status === 402) notifySubscriptionRequired(data);
  throw new ApiError(status, data);
}

export interface BinaryFile {
  mime: string;
  base64: string;
}

/** Descarga un archivo binario con la sesión; los errores sí vienen cifrados como en `request`. */
export async function requestFile(path: string): Promise<BinaryFile> {
  const token = session.token;
  const payload = createPayloadSession(environment.payloadPublicKey);
  const headers: Record<string, string> = {
    [PAYLOAD_HEADER]: payload.publicKey,
    ...PAYLOAD_ACCEPT_HEADERS,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { method: 'GET', headers });
  } catch {
    throw new ApiError(0);
  }
  if (!response.ok) return fail(response.status, await readBody(response, payload), token);
  try {
    const bytes = new Uint8Array(await response.arrayBuffer());
    return {
      mime: response.headers.get('content-type')?.split(';')[0].trim() ?? '',
      base64: bytesToBase64(bytes),
    };
  } catch {
    throw new ApiError(0);
  }
}
