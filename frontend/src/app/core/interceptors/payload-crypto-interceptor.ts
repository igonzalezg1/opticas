import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpParams,
  HttpResponse,
} from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { catchError, concatMap, from, map, of, switchMap, throwError } from 'rxjs';
import {
  createPayloadSession,
  PAYLOAD_ACCEPT,
  PAYLOAD_ACCEPT_HEADER,
  PAYLOAD_HEADER,
} from '../utils/payload-crypto';

/**
 * Cifra query params (→ `?_q=...`) y body (→ `{ _p }`), y descifra la respuesta de cada llamada
 * al API. Va después de authInterceptor, así este ya ve los errores descifrados. Los FormData
 * viajan tal cual; su query y su respuesta sí van cifrados.
 */
export const payloadCryptoInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(`${environment.apiUrl}/`)) return next(req);

  const session = createPayloadSession(environment.payloadPublicKey);
  const [path, inline = ''] = req.url.split('?');
  const query: Record<string, string | string[]> = {};
  const add = (k: string, values: string[]) => {
    const all = [...([] as string[]).concat(query[k] ?? []), ...values];
    query[k] = all.length === 1 ? all[0] : all;
  };
  new URLSearchParams(inline).forEach((v, k) => add(k, [v]));
  req.params.keys().forEach((k) => add(k, req.params.getAll(k) ?? []));

  const plainBody = req.body === null || req.body === undefined || req.body instanceof FormData;
  const encrypted = req.clone({
    url: path,
    params: Object.keys(query).length
      ? new HttpParams().set('_q', session.seal(query))
      : new HttpParams(),
    body: plainBody ? req.body : { _p: session.seal(req.body) },
    setHeaders: {
      [PAYLOAD_HEADER]: session.publicKey,
      ...(PAYLOAD_ACCEPT ? { [PAYLOAD_ACCEPT_HEADER]: PAYLOAD_ACCEPT } : {}),
    },
  });

  return next(encrypted).pipe(
    concatMap((event) =>
      event instanceof HttpResponse
        ? from(session.open(event.body)).pipe(map((body) => event.clone({ body })))
        : of(event),
    ),
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse)) return throwError(() => err);
      const { headers, status, statusText, url } = err;
      return from(session.open(err.error)).pipe(
        switchMap((error) =>
          throwError(
            () =>
              new HttpErrorResponse({ error, headers, status, statusText, url: url ?? undefined }),
          ),
        ),
      );
    }),
  );
};
