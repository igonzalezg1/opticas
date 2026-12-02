/* eslint-disable no-bitwise -- codificación base64 por grupos de bits */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let result = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const chunk = (bytes[index] << 16) | ((bytes[index + 1] ?? 0) << 8) | (bytes[index + 2] ?? 0);
    result += ALPHABET[(chunk >> 18) & 63] + ALPHABET[(chunk >> 12) & 63];
    result += index + 1 < bytes.length ? ALPHABET[(chunk >> 6) & 63] : '=';
    result += index + 2 < bytes.length ? ALPHABET[chunk & 63] : '=';
  }
  return result;
}

export function base64ByteLength(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}
