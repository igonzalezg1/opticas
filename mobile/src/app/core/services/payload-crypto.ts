import { gcm } from '@noble/ciphers/aes.js';
import { concatBytes, randomBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

/**
 * Cifrado de payloads (v1), idéntico al del backend (common/crypto/payload-crypto.ts):
 * par X25519 efímero por petición + HKDF-SHA256 → AES-256-GCM. Sellado = base64url(iv[12] || ciphertext || tag).
 * Requiere crypto.getRandomValues (react-native-get-random-values, importado en index.js).
 * Las respuestas grandes llegan comprimidas con Brotli antes de cifrarse (`{ _p, _z }`).
 */
export const PAYLOAD_HEADER = 'X-Payload-Key';

type Decompress = (bytes: Uint8Array) => Uint8Array;

// El descompresor arma su diccionario al cargarse; si algo falla ahí, la app sigue sin compresión.
const brotli: Decompress | null = (() => {
  try {
    return (require('brotli/decompress') as { decompress: Decompress }).decompress;
  } catch {
    return null;
  }
})();

/** Le dice al API qué compresión sabe abrir la app. */
export const PAYLOAD_ACCEPT_HEADERS: Record<string, string> = brotli
  ? { 'X-Payload-Accept': 'br' }
  : {};
const AAD_REQUEST = utf8ToBytes('mc-req');
const AAD_RESPONSE = utf8ToBytes('mc-res');
const PAYLOAD_INFO = utf8ToBytes('nitido-payload-v1');

/* eslint-disable no-bitwise -- base64url propio: Hermes no expone btoa/atob en sus tipos */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const toB64url = (bytes: Uint8Array) => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = Math.min(4, Math.ceil(((bytes.length - i) * 8) / 6));
    for (let j = 0; j < chars; j++) out += B64[(n >> (18 - 6 * j)) & 63];
  }
  return out;
};

const fromB64url = (s: string) => {
  const out = new Uint8Array(Math.floor((s.length * 6) / 8));
  let buffer = 0;
  let bits = 0;
  let o = 0;
  for (const c of s) {
    buffer = (buffer << 6) | B64.indexOf(c);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buffer >> bits) & 255;
    }
  }
  return out;
};
/**
 * UTF-8 → string. `bytesToUtf8` de noble usa `TextDecoder`, que el Hermes de RN 0.87 no trae
 * (sí trae `TextEncoder`); sin esto ninguna respuesta cifrada se podía abrir en la app.
 */
const bytesToUtf8 = (bytes: Uint8Array) => {
  const Decoder = (globalThis as { TextDecoder?: new () => { decode(b: Uint8Array): string } })
    .TextDecoder;
  if (Decoder) return new Decoder().decode(bytes);
  const codes: number[] = [];
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i++];
    let code: number;
    if (b < 0x80) code = b;
    else if (b < 0xe0) code = ((b & 0x1f) << 6) | (bytes[i++] & 0x3f);
    else if (b < 0xf0) code = ((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
    else {
      code =
        ((b & 0x07) << 18) |
        ((bytes[i++] & 0x3f) << 12) |
        ((bytes[i++] & 0x3f) << 6) |
        (bytes[i++] & 0x3f);
    }
    codes.push(code);
    if (codes.length >= 4096) out += String.fromCodePoint(...codes.splice(0));
  }
  return out + String.fromCodePoint(...codes);
};
/* eslint-enable no-bitwise */

export interface PayloadSession {
  /** Pública efímera que va en el header X-Payload-Key. */
  publicKey: string;
  seal(value: unknown): string;
  /** Descifra una respuesta `{ _p }`; cualquier otro valor (p. ej. un error de red) se devuelve tal cual. */
  open(body: unknown): unknown;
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
        concatBytes(iv, gcm(key, iv, AAD_REQUEST).encrypt(utf8ToBytes(JSON.stringify(value))))
      );
    },
    open: (body) => {
      const { _p: sealed, _z: encoding } = (body ?? {}) as { _p?: unknown; _z?: unknown };
      if (typeof sealed !== 'string') return body;
      const data = fromB64url(sealed);
      if (encoding === undefined) {
        return JSON.parse(
          bytesToUtf8(gcm(key, data.subarray(0, 12), AAD_RESPONSE).decrypt(data.subarray(12)))
        );
      }
      if (encoding !== 'br' || !brotli) throw new Error('Compresión de payload desconocida');
      const packed = gcm(key, data.subarray(0, 12), utf8ToBytes('mc-res:br')).decrypt(
        data.subarray(12)
      );
      return JSON.parse(bytesToUtf8(brotli(packed)));
    },
  };
}
