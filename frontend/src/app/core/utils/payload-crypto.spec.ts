import { gcm } from '@noble/ciphers/aes.js';
import { concatBytes, randomBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { createPayloadSession, PAYLOAD_ACCEPT } from './payload-crypto';

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const fromB64url = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const deflateRaw = async (bytes: Uint8Array) => {
  const stream = new CompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  void writer.write(bytes as BufferSource);
  void writer.close();
  const chunks: Uint8Array[] = [];
  const reader = stream.readable.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return concatBytes(...chunks);
    chunks.push(value);
  }
};

describe('payload-crypto', () => {
  const serverSecret = x25519.utils.randomSecretKey();
  const session = createPayloadSession(b64url(x25519.getPublicKey(serverSecret)));
  const clientPublic = fromB64url(session.publicKey);
  const key = hkdf(
    sha256,
    x25519.getSharedSecret(serverSecret, clientPublic),
    clientPublic,
    utf8ToBytes('nitido-payload-v1'),
    32,
  );
  const sealed = (plain: Uint8Array, aad: string) => {
    const iv = randomBytes(12);
    return b64url(concatBytes(iv, gcm(key, iv, utf8ToBytes(aad)).encrypt(plain)));
  };
  const value = { items: Array.from({ length: 50 }, (_, id) => ({ id, name: `Señora ${id}` })) };
  const json = utf8ToBytes(JSON.stringify(value));

  it('pide una compresión que el navegador sabe abrir', () => {
    expect(['br', 'deflate']).toContain(PAYLOAD_ACCEPT);
  });

  it('abre una respuesta sin comprimir', async () => {
    expect(await session.open({ _p: sealed(json, 'mc-res') })).toEqual(value);
  });

  it('abre una respuesta comprimida antes de cifrarse', async () => {
    const body = { _p: sealed(await deflateRaw(json), 'mc-res:deflate'), _z: 'deflate' };
    expect(await session.open(body)).toEqual(value);
  });

  it('rechaza una respuesta a la que le cambiaron la compresión en el camino', async () => {
    const body = { _p: sealed(await deflateRaw(json), 'mc-res:deflate') };
    await expect(session.open(body)).rejects.toThrow();
  });

  it('deja pasar lo que no viene cifrado', async () => {
    const blob = new Blob(['x']);
    expect(await session.open(blob)).toBe(blob);
    expect(await session.open(null)).toBeNull();
  });
});
