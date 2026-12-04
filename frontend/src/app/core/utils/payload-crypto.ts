import { gcm } from '@noble/ciphers/aes.js';
import { bytesToUtf8, concatBytes, randomBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

/**
 * Cifrado de payloads (v1), idéntico al del backend (common/crypto/payload-crypto.ts):
 * par X25519 efímero por petición + HKDF-SHA256 → AES-256-GCM. Sellado = base64url(iv[12] || ciphertext || tag).
 * Las respuestas grandes llegan comprimidas antes de cifrarse (`{ _p, _z }`).
 */
export const PAYLOAD_HEADER = 'X-Payload-Key';
export const PAYLOAD_ACCEPT_HEADER = 'X-Payload-Accept';
const AAD_REQUEST = utf8ToBytes('mc-req');
const AAD_RESPONSE = utf8ToBytes('mc-res');
const PAYLOAD_INFO = utf8ToBytes('nitido-payload-v1');

const toB64url = (bytes: Uint8Array) => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const STREAM_FORMATS: Record<string, string> = { br: 'brotli', deflate: 'deflate-raw' };

const canInflate = (encoding: string) => {
  try {
    new DecompressionStream(STREAM_FORMATS[encoding] as CompressionFormat);
    return true;
  } catch {
    return false;
  }
};

/** Compresión que este navegador abre sin librerías: Brotli donde ya existe y, si no, deflate. */
export const PAYLOAD_ACCEPT =
  typeof DecompressionStream === 'undefined' ? null : (['br', 'deflate'].find(canInflate) ?? null);

const inflate = async (bytes: Uint8Array, encoding: string) => {
  const format = STREAM_FORMATS[encoding];
  if (!format) throw new Error('Compresión de payload desconocida');
  const stream = new DecompressionStream(format as CompressionFormat);
  const writer = stream.writable.getWriter();
  // Si los datos vienen dañados, el error sale por la lectura de abajo.
  const ignore = () => undefined;
  writer.write(bytes as BufferSource).catch(ignore);
  writer.close().catch(ignore);
  const chunks: Uint8Array[] = [];
  const reader = stream.readable.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return concatBytes(...chunks);
    chunks.push(value);
  }
};

export interface PayloadSession {
  /** Pública efímera que va en el header X-Payload-Key. */
  publicKey: string;
  seal(value: unknown): string;
  /** Descifra una respuesta `{ _p }`; cualquier otro valor (p. ej. un archivo) se devuelve tal cual. */
  open<T>(body: T): Promise<T>;
}

export function createPayloadSession(serverPublicKey: string): PayloadSession {
  const secret = x25519.utils.randomSecretKey();
  const publicKey = x25519.getPublicKey(secret);
  const shared = x25519.getSharedSecret(secret, fromB64url(serverPublicKey));
  const key = hkdf(sha256, shared, publicKey, PAYLOAD_INFO, 32);

  return {
    publicKey: toB64url(publicKey),
    seal: (value) => {
      const iv = randomBytes(12);
      return toB64url(
        concatBytes(iv, gcm(key, iv, AAD_REQUEST).encrypt(utf8ToBytes(JSON.stringify(value)))),
      );
    },
    open: async (body) => {
      const { _p: sealed, _z: encoding } = (body ?? {}) as { _p?: unknown; _z?: unknown };
      if (typeof sealed !== 'string') return body;
      const data = fromB64url(sealed);
      const aad = typeof encoding === 'string' ? utf8ToBytes(`mc-res:${encoding}`) : AAD_RESPONSE;
      const plain = gcm(key, data.subarray(0, 12), aad).decrypt(data.subarray(12));
      return JSON.parse(
        bytesToUtf8(typeof encoding === 'string' ? await inflate(plain, encoding) : plain),
      );
    },
  };
}
