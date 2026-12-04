// Deja junto a cada archivo de texto de la web su copia `.br` con Brotli al máximo. Caddy la
// sirve tal cual (`precompressed br`), así que el servidor no gasta CPU en cada visita.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

const EXTENSIONS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.svg',
  '.txt',
  '.xml',
  '.map',
  '.wasm',
  '.webmanifest',
]);
const MIN_BYTES = 1024;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else yield path;
  }
}

for (const root of process.argv.slice(2)) {
  let before = 0;
  let after = 0;
  for (const path of files(root)) {
    if (!EXTENSIONS.has(extname(path))) continue;
    const plain = readFileSync(path);
    if (plain.length < MIN_BYTES) continue;
    const packed = brotliCompressSync(plain, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
        [constants.BROTLI_PARAM_SIZE_HINT]: plain.length,
      },
    });
    if (packed.length >= plain.length) continue;
    writeFileSync(`${path}.br`, packed);
    before += plain.length;
    after += packed.length;
  }
  const kb = (bytes) => `${Math.round(bytes / 1024)} kB`;
  console.log(`${root}: ${kb(before)} → ${kb(after)} con Brotli`);
}
