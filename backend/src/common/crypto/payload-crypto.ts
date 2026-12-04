import {
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  hkdfSync,
  KeyObject,
  randomBytes,
} from 'crypto';

/**
 * Cifrado de payloads (v1), idéntico al de la web, la consola y la app:
 *  - El cliente genera un par X25519 efímero por petición y manda su pública en el header X-Payload-Key.
 *  - Llave AES-256-GCM = HKDF-SHA256(X25519(efímera, servidor), salt = pública efímera, info = PAYLOAD_INFO).
 *  - Cada mensaje sellado es base64url(iv[12] || ciphertext || tag[16]); el AAD distingue petición de respuesta.
 *  - Si el cliente manda X-Payload-Accept (`br`, `deflate`), la respuesta se comprime antes de cifrarse:
 *    llega como `{ _p, _z }` y su AAD es `mc-res:<_z>`, así nadie puede cambiar `_z` en el camino.
 */
export const PAYLOAD_HEADER = 'x-payload-key';
export const AAD_REQUEST = 'mc-req';
export const AAD_RESPONSE = 'mc-res';
const PAYLOAD_INFO = 'nitido-payload-v1';

// Prefijos DER para importar llaves X25519 crudas (32 bytes).
const PKCS8_PREFIX = Buffer.from('302e020100300506032b656e04220420', 'hex');
const SPKI_PREFIX = Buffer.from('302a300506032b656e032100', 'hex');

const raw32 = (b64url: string, what: string) => {
  const bytes = Buffer.from(b64url, 'base64url');
  if (bytes.length !== 32) throw new Error(`${what} inválida`);
  return bytes;
};

export const importPrivateKey = (b64url: string): KeyObject =>
  createPrivateKey({
    key: Buffer.concat([PKCS8_PREFIX, raw32(b64url, 'PAYLOAD_PRIVATE_KEY')]),
    format: 'der',
    type: 'pkcs8',
  });

/** Pública (base64url) que corresponde a la privada del servidor; es la que llevan los clientes. */
export const publicKeyOf = (privateKey: KeyObject): string =>
  createPublicKey(privateKey)
    .export({ format: 'der', type: 'spki' })
    .subarray(-32)
    .toString('base64url');

export const derivePayloadKey = (
  serverPrivate: KeyObject,
  clientPublicB64: string,
): Buffer => {
  const clientPublic = raw32(clientPublicB64, 'X-Payload-Key');
  const publicKey = createPublicKey({
    key: Buffer.concat([SPKI_PREFIX, clientPublic]),
    format: 'der',
    type: 'spki',
  });
  const shared = diffieHellman({ privateKey: serverPrivate, publicKey });
  return Buffer.from(
    hkdfSync('sha256', shared, clientPublic, PAYLOAD_INFO, 32),
  );
};

export const seal = (
  key: Buffer,
  plaintext: string | Buffer,
  aad: string,
): string => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(
    Buffer.from(aad),
  );
  const ct = Buffer.concat([
    cipher.update(
      typeof plaintext === 'string'
        ? Buffer.from(plaintext, 'utf8')
        : plaintext,
    ),
    cipher.final(),
  ]);
  return Buffer.concat([iv, ct, cipher.getAuthTag()]).toString('base64url');
};

export const open = (key: Buffer, sealed: string, aad: string): string =>
  openBytes(key, sealed, aad).toString('utf8');

export const openBytes = (key: Buffer, sealed: string, aad: string): Buffer => {
  const data = Buffer.from(sealed, 'base64url');
  if (data.length < 28) throw new Error('payload cifrado inválido');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    data.subarray(0, 12),
  ).setAAD(Buffer.from(aad));
  decipher.setAuthTag(data.subarray(data.length - 16));
  return Buffer.concat([
    decipher.update(data.subarray(12, data.length - 16)),
    decipher.final(),
  ]);
};
