import { generateKeyPairSync } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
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
});
