import { gcm } from '@noble/ciphers/aes.js';
import { concatBytes, randomBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import {
  createPayloadSession,
  PAYLOAD_ACCEPT_HEADERS,
} from '../src/app/core/services/payload-crypto';

// La app no lleva los tipos de Node; aquí solo hacen de servidor.
type Bytes = Uint8Array & { toString(encoding: string): string };
const { Buffer } = require('buffer') as {
  Buffer: { from(data: unknown, encoding?: string): Bytes };
};
const { brotliCompressSync } = require('zlib') as {
  brotliCompressSync(data: Uint8Array): Uint8Array;
};

const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');

describe('payload-crypto', () => {
  const serverSecret = x25519.utils.randomSecretKey();
  const session = createPayloadSession(b64url(x25519.getPublicKey(serverSecret)));
  const clientPublic = new Uint8Array(Buffer.from(session.publicKey, 'base64url'));
  const key = hkdf(
    sha256,
    x25519.getSharedSecret(serverSecret, clientPublic),
    clientPublic,
    utf8ToBytes('nitido-payload-v1'),
    32
  );
  const sealed = (plain: Uint8Array, aad: string) => {
    const iv = randomBytes(12);
    return b64url(concatBytes(iv, gcm(key, iv, utf8ToBytes(aad)).encrypt(plain)));
  };
  const value = {
    items: Array.from({ length: 300 }, (_, id) => ({ id, name: `Señora Núñez ${id}`, ok: true })),
  };
  const json = new Uint8Array(Buffer.from(JSON.stringify(value)));
  const packed = new Uint8Array(brotliCompressSync(json));

  it('le pide Brotli al API', () => {
    expect(PAYLOAD_ACCEPT_HEADERS).toEqual({ 'X-Payload-Accept': 'br' });
  });

  it('abre una respuesta sin comprimir', () => {
    expect(session.open({ _p: sealed(json, 'mc-res') })).toEqual(value);
  });

  it('abre una respuesta comprimida con Brotli antes de cifrarse', () => {
    expect(packed.length).toBeLessThan(json.length / 4);
    expect(session.open({ _p: sealed(packed, 'mc-res:br'), _z: 'br' })).toEqual(value);
  });

  it('rechaza una respuesta a la que le cambiaron la compresión en el camino', () => {
    expect(() => session.open({ _p: sealed(packed, 'mc-res:br') })).toThrow();
    expect(() => session.open({ _p: sealed(json, 'mc-res'), _z: 'br' })).toThrow();
  });
});
