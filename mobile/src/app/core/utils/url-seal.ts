/* eslint-disable no-bitwise */
/**
 * Sella lo que se ve en la barra de direcciones: los ids de las rutas y los query params. La
 * llave viaja en la aplicación, así que esto solo evita que los datos queden a la vista o que
 * alguien cambie un número por otro; quién puede ver cada cosa lo decide el API.
 */
const KEY = [0x6e17d0a5, 0x3f2c91b7, 0x9a4be013, 0x51c7f62d, 0xc38a5e49, 0x27d94f8b];
const CHECK = 0x5ea1;
const HALF = 0x1000000;
const MAX_ID = 0xffffffff;
const ID_LENGTH = 9;
const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Nombre del query param que lleva a los demás ya sellados. */
export const SEALED_QUERY_PARAM = '_';

function mix(value: number): number {
  let h = value | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

const round = (half: number, key: number) => mix(half ^ key) % HALF;

/** Id numérico → nueve letras y números; `null` si no es un id válido. */
export function sealId(id: number): string | null {
  if (!Number.isInteger(id) || id < 0 || id > MAX_ID) return null;
  const block = id * 0x10000 + CHECK;
  let left = Math.floor(block / HALF);
  let right = block % HALF;
  for (const key of KEY) [left, right] = [right, left ^ round(right, key)];
  let rest = left * HALF + right;
  let token = '';
  for (let i = 0; i < ID_LENGTH; i++) {
    token = BASE62[rest % 62] + token;
    rest = Math.floor(rest / 62);
  }
  return token;
}

/** El id de un token de `sealId`; `null` si el texto no es un token. */
export function unsealId(token: string): number | null {
  if (token.length !== ID_LENGTH) return null;
  let block = 0;
  for (const char of token) {
    const digit = BASE62.indexOf(char);
    if (digit < 0) return null;
    block = block * 62 + digit;
  }
  if (block >= HALF * HALF) return null;
  let left = Math.floor(block / HALF);
  let right = block % HALF;
  for (let i = KEY.length - 1; i >= 0; i--) [left, right] = [right ^ round(left, KEY[i]), left];
  const plain = left * HALF + right;
  return plain % 0x10000 === CHECK ? Math.floor(plain / 0x10000) : null;
}

function digest(bytes: number[]): number {
  let h = KEY[0];
  for (const byte of bytes) h = mix(h ^ byte) + KEY[1];
  return mix(h ^ bytes.length);
}

function mask(bytes: number[], seed: number): number[] {
  let state = seed ^ KEY[2];
  return bytes.map((byte, index) => {
    state = mix(state + KEY[3] + index);
    return byte ^ (state & 0xff);
  });
}

function toBase64Url(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const chunk = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += BASE64URL[(chunk >>> 18) & 63] + BASE64URL[(chunk >>> 12) & 63];
    if (i + 1 < bytes.length) out += BASE64URL[(chunk >>> 6) & 63];
    if (i + 2 < bytes.length) out += BASE64URL[chunk & 63];
  }
  return out;
}

function fromBase64Url(text: string): number[] | null {
  if (text.length % 4 === 1) return null;
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of text) {
    const value = BASE64URL.indexOf(char);
    if (value < 0) return null;
    buffer = ((buffer << 6) | value) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >>> bits) & 0xff);
    }
  }
  return bytes;
}

const wordBytes = (word: number) => [
  word >>> 24,
  (word >>> 16) & 0xff,
  (word >>> 8) & 0xff,
  word & 0xff,
];

/**
 * Sella un texto (la cadena de query ya codificada). El mismo texto da siempre el mismo
 * resultado: el router compara direcciones y un enlace compartido debe seguir sirviendo.
 */
export function sealText(text: string): string {
  const bytes = Array.from(encodeURI(text), (char) => char.charCodeAt(0));
  const tag = digest(bytes);
  return toBase64Url([...wordBytes(tag), ...mask(bytes, tag)]);
}

/** El texto de `sealText`; `null` si no se selló aquí o llegó alterado. */
export function unsealText(sealed: string): string | null {
  const bytes = fromBase64Url(sealed);
  if (!bytes || bytes.length < 4) return null;
  const tag = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const plain = mask(bytes.slice(4), tag);
  if (digest(plain) !== tag) return null;
  try {
    return decodeURI(String.fromCharCode(...plain));
  } catch {
    return null;
  }
}

const NOT_FOUND_PATH = '/no-encontrado';

function splitUrl(url: string): { path: string; query: string; fragment: string } {
  const hash = url.indexOf('#');
  const fragment = hash < 0 ? '' : url.slice(hash);
  const rest = hash < 0 ? url : url.slice(0, hash);
  const mark = rest.indexOf('?');
  return mark < 0
    ? { path: rest, query: '', fragment }
    : { path: rest.slice(0, mark), query: rest.slice(mark + 1), fragment };
}

/** Dirección interna → la que se muestra: ids de ruta y query params sellados. */
export function sealUrl(url: string): string {
  const { path, query, fragment } = splitUrl(url);
  const sealedPath = path
    .split('/')
    .map((segment) => (/^\d+$/.test(segment) ? (sealId(Number(segment)) ?? segment) : segment))
    .join('/');
  const sealedQuery = query ? `?${SEALED_QUERY_PARAM}=${sealText(query)}` : '';
  return `${sealedPath}${sealedQuery}${fragment}`;
}

/**
 * Dirección mostrada → la interna. Un id escrito a mano (un número a la vista) no se acepta y
 * lleva a la página de no encontrado. Los query params sin sellar sí pasan: así llegan los
 * enlaces de fuera (la app, los regresos de otros servicios).
 */
export function unsealUrl(url: string): string {
  const { path, query, fragment } = splitUrl(url);
  const segments = path.split('/');
  if (segments.some((segment) => /^\d+$/.test(segment))) return NOT_FOUND_PATH;
  const plainPath = segments
    .map((segment) => {
      const id = unsealId(segment);
      return id === null ? segment : String(id);
    })
    .join('/');
  const pairs = query
    .split('&')
    .filter(Boolean)
    .map((pair) => {
      if (!pair.startsWith(`${SEALED_QUERY_PARAM}=`)) return pair;
      return unsealText(pair.slice(SEALED_QUERY_PARAM.length + 1)) ?? '';
    })
    .filter(Boolean);
  return `${plainPath}${pairs.length ? `?${pairs.join('&')}` : ''}${fragment}`;
}
