import { generateKeyPairSync } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { brotliDecompressSync, inflateRawSync } from 'zlib';
import {
  derivePayloadKey,
  importPrivateKey,
  open,
  openBytes,
} from './payload-crypto';
import { payloadEncryption } from './payload-encryption.middleware';

const privateKey = generateKeyPairSync('x25519')
  .privateKey.export({ format: 'der', type: 'pkcs8' })
  .subarray(-32)
  .toString('base64url');

const run = (
  required: boolean,
  path: string,
  headers: Record<string, string> = {},
) => {
  const res = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  const next: NextFunction = jest.fn();
  payloadEncryption({ privateKey, required })(
    { path, headers, body: Buffer.from('{}') } as unknown as Request,
    res as unknown as Response,
    next,
  );
  return { res, next };
};

describe('payloadEncryption', () => {
  it('deja pasar peticiones sin cifrar mientras no sea obligatorio', () => {
    expect(run(false, '/api/users/me').next).toHaveBeenCalled();
  });

  it('con el cifrado obligatorio rechaza las peticiones en claro', () => {
    const { res, next } = run(true, '/api/users/me');
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('exime la revisión de salud, los webhooks y lo que no es del API', () => {
    for (const path of ['/api/health', '/api/webhooks/stripe', '/consola']) {
      expect(run(true, path).next).toHaveBeenCalled();
    }
  });

  it('nunca toca los webhooks: su firma depende del cuerpo crudo', () => {
    // Aun con una llave de cliente inválida, la petición pasa intacta y su respuesta no se cifra.
    const { res, next } = run(true, '/api/webhooks/stripe', {
      'x-payload-key': 'no-es-una-llave',
    });
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  describe('compresión antes de cifrar', () => {
    const clientKey = generateKeyPairSync('x25519')
      .publicKey.export({ format: 'der', type: 'spki' })
      .subarray(-32)
      .toString('base64url');
    const key = derivePayloadKey(importPrivateKey(privateKey), clientKey);
    const big = {
      items: Array.from({ length: 200 }, (_, id) => ({
        id,
        name: `Armazón de acetato ${id}`,
        status: 'active',
      })),
    };
    const respond = (payload: unknown, accept?: string) => {
      const sent = jest.fn();
      const res = { status: jest.fn(), json: sent };
      payloadEncryption({ privateKey, required: true })(
        {
          path: '/api/products',
          originalUrl: '/api/products',
          headers: {
            'x-payload-key': clientKey,
            ...(accept ? { 'x-payload-accept': accept } : {}),
          },
        } as unknown as Request,
        res as unknown as Response,
        jest.fn(),
      );
      (res.json as (body: unknown) => void)(payload);
      return (sent.mock.calls as [{ _p: string; _z?: string }][])[0][0];
    };

    it.each([
      ['br', 'br', brotliDecompressSync],
      ['deflate', 'deflate', inflateRawSync],
      ['deflate, br', 'br', brotliDecompressSync],
    ])('con %s responde %s y se abre igual', (accept, encoding, inflate) => {
      const body = respond(big, accept);
      expect(body._z).toBe(encoding);
      const plain = inflate(openBytes(key, body._p, `mc-res:${encoding}`));
      expect(JSON.parse(plain.toString('utf8'))).toEqual(big);
      expect(body._p.length).toBeLessThan(respond(big)._p.length / 3);
    });

    it('sin la cabecera, o con una compresión desconocida, responde como antes', () => {
      for (const accept of [undefined, 'zstd']) {
        const body = respond(big, accept);
        expect(body._z).toBeUndefined();
        expect(JSON.parse(open(key, body._p, 'mc-res'))).toEqual(big);
      }
    });

    it('no comprime las respuestas chicas', () => {
      const body = respond({ ok: true }, 'br');
      expect(body._z).toBeUndefined();
      expect(JSON.parse(open(key, body._p, 'mc-res'))).toEqual({ ok: true });
    });
  });
});
