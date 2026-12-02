import { gcm } from '@noble/ciphers/aes.js';
import { bytesToUtf8, concatBytes, randomBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

/**
 * Cifrado de payloads (v1), idéntico al del backend (common/crypto/payload-crypto.ts):
 * par X25519 efímero por petición + HKDF-SHA256 → AES-256-GCM. Sellado = base64url(iv[12] || ciphertext || tag).
 */
export const PAYLOAD_HEADER = 'X-Payload-Key';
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

export interface PayloadSession {
  /** Pública efímera que va en el header X-Payload-Key. */
  publicKey: string;
  seal(value: unknown): string;
  /** Descifra una respuesta `{ _p }`; cualquier otro valor (p. ej. un archivo) se devuelve tal cual. */
  open<T>(body: T): T;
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
    open: (body) => {
      const sealed = (body as { _p?: unknown } | null)?._p;
      if (typeof sealed !== 'string') return body;
      const data = fromB64url(sealed);
      return JSON.parse(
        bytesToUtf8(gcm(key, data.subarray(0, 12), AAD_RESPONSE).decrypt(data.subarray(12))),
      );
    },
  };
}
