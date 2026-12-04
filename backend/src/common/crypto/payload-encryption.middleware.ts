import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import {
  ACCEPT_HEADER,
  acceptedEncoding,
  compress,
} from './payload-compression';
import {
  AAD_REQUEST,
  AAD_RESPONSE,
  derivePayloadKey,
  importPrivateKey,
  open,
  PAYLOAD_HEADER,
  publicKeyOf,
  seal,
} from './payload-crypto';

interface Options {
  privateKey: string;
  required: boolean;
}

/**
 * Rutas que aceptan peticiones sin cifrar aunque el cifrado sea obligatorio: la revisión de
 * salud (la usan Docker y Caddy), las imágenes (las pide una etiqueta `<img>`), la descarga de
 * la copia de datos (la abre el navegador) y los webhooks, que mandan servicios externos que no
 * conocen la llave.
 */
const isExempt = (path: string) =>
  !path.startsWith('/api/') ||
  path === '/api/health' ||
  path === '/api/export/download' ||
  (path.startsWith('/api/media/') && path.length > '/api/media/'.length) ||
  path.startsWith('/api/webhooks/');

const isWebhook = (path: string) => path.startsWith('/api/webhooks/');

const reject = (res: Response, message: string) =>
  res.status(400).json({ statusCode: 400, error: 'Bad Request', message });

/**
 * Descifra query params (?_q=...) y body ({ _p }) de las peticiones que traen X-Payload-Key, y
 * cifra su respuesta JSON con la misma llave. Va como middleware de Express después del parser
 * de JSON y antes de las rutas de Nest. Los archivos que se descargan no son JSON y salen tal cual.
 */
export function payloadEncryption({ privateKey, required }: Options) {
  const serverKey = importPrivateKey(privateKey);
  new Logger('PayloadEncryption').log(
    `Cifrado de payloads activo (${required ? 'obligatorio' : 'opcional'}); pública: ${publicKeyOf(serverKey)}`,
  );

  return (req: Request, res: Response, next: NextFunction) => {
    // Los webhooks nunca se descifran ni se cifra su respuesta: su firma se calcula sobre el
    // cuerpo crudo y debe llegar intacto.
    if (isWebhook(req.path)) return next();
    const clientKey = req.headers[PAYLOAD_HEADER];
    if (typeof clientKey !== 'string') {
      if (required && !isExempt(req.path)) {
        return reject(res, 'La petición debe ir cifrada.');
      }
      return next();
    }

    let key: Buffer;
    try {
      key = derivePayloadKey(serverKey, clientKey);
      const sealedQuery = new URL(
        req.originalUrl,
        'http://local',
      ).searchParams.get('_q');
      if (sealedQuery) {
        // En Express 5 req.query es un getter; se sustituye en la instancia para que @Query() vea los valores reales.
        const query = JSON.parse(open(key, sealedQuery, AAD_REQUEST)) as Record<
          string,
          string | string[]
        >;
        Object.defineProperty(req, 'query', {
          value: query,
          writable: true,
          configurable: true,
          enumerable: true,
        });
      }
      const body = req.body as { _p?: unknown } | undefined;
      if (body && typeof body._p === 'string') {
        req.body = JSON.parse(open(key, body._p, AAD_REQUEST)) as unknown;
      }
    } catch {
      return reject(res, 'No se pudo descifrar la petición.');
    }

    const json = res.json.bind(res);
    const encoding = acceptedEncoding(req.headers[ACCEPT_HEADER]);
    res.json = (payload: unknown) => {
      if (payload === undefined) return json(payload);
      const text = JSON.stringify(payload);
      const packed = encoding ? compress(text, encoding) : null;
      return packed
        ? json({
            _p: seal(key, packed, `${AAD_RESPONSE}:${encoding}`),
            _z: encoding,
          })
        : json({ _p: seal(key, text, AAD_RESPONSE) });
    };
    next();
  };
}
