import { brotliCompressSync, constants, deflateRawSync } from 'zlib';

export const ACCEPT_HEADER = 'x-payload-accept';

export type PayloadEncoding = 'br' | 'deflate';

const PREFERENCE: PayloadEncoding[] = ['br', 'deflate'];

// Por debajo de esto la cabecera del formato se come lo que se ahorra.
const MIN_BYTES = 1024;

/** La mejor compresión que el cliente dice saber abrir; `null` si no manda ninguna conocida. */
export const acceptedEncoding = (header: unknown): PayloadEncoding | null => {
  if (typeof header !== 'string') return null;
  const offered = header.split(',').map((item) => item.trim().toLowerCase());
  return PREFERENCE.find((encoding) => offered.includes(encoding)) ?? null;
};

/**
 * Comprime antes de cifrar: lo cifrado ya no se puede comprimir, así que la compresión HTTP del
 * proxy no sirve para estas respuestas. Devuelve `null` cuando no vale la pena.
 */
export const compress = (
  text: string,
  encoding: PayloadEncoding,
): Buffer | null => {
  const plain = Buffer.from(text, 'utf8');
  if (plain.length < MIN_BYTES) return null;
  const packed =
    encoding === 'br'
      ? brotliCompressSync(plain, {
          params: {
            [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
            // Calidad 5: casi lo mismo que la máxima en JSON, en milisegundos.
            [constants.BROTLI_PARAM_QUALITY]: 5,
            [constants.BROTLI_PARAM_SIZE_HINT]: plain.length,
          },
        })
      : deflateRawSync(plain, { level: 6 });
  return packed.length < plain.length ? packed : null;
};
