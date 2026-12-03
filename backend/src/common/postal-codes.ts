import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { MEXICO_STATES } from './mexico';

export interface PostalCodeInfo {
  postalCode: string;
  /** Código del estado (`MEXICO_STATES`). */
  state: string;
  /** Municipio o alcaldía. */
  city: string;
  /** Colonias que comparten el código. */
  neighborhoods: string[];
  /** Centro aproximado de la zona, para ubicar el mapa. */
  latitude: number;
  longitude: number;
}

const FILE = join(__dirname, '..', '..', 'assets', 'postal-codes-mx.tsv.gz');

/** Nombres oficiales de GeoNames que no coinciden con los de `MEXICO_STATES`. */
const STATE_ALIASES: Record<string, string> = {
  'Coahuila de Zaragoza': 'COA',
  México: 'MEX',
  'Michoacán de Ocampo': 'MIC',
  'Veracruz de Ignacio de la Llave': 'VER',
};

const stateCode = (name: string) =>
  STATE_ALIASES[name] ??
  MEXICO_STATES.find((state) => state.name === name)?.code ??
  '';

let lines: Map<string, string> | undefined;

function load(): Map<string, string> {
  const loaded = new Map<string, string>();
  for (const line of gunzipSync(readFileSync(FILE))
    .toString('utf8')
    .split('\n')) {
    if (line) loaded.set(line.slice(0, 5), line.slice(6));
  }
  return loaded;
}

/**
 * Catálogo de códigos postales de México (datos abiertos de GeoNames). Viene dentro del API
 * para no depender de un servicio externo; se lee al primer uso.
 */
export function findPostalCode(postalCode: string): PostalCodeInfo | null {
  lines ??= load();
  const line = lines.get(postalCode);
  if (!line) return null;
  const [state, city, latitude, longitude, neighborhoods] = line.split('\t');
  return {
    postalCode,
    state: stateCode(state),
    city,
    neighborhoods: neighborhoods
      .split('|')
      .sort((a, b) => a.localeCompare(b, 'es')),
    latitude: Number(latitude),
    longitude: Number(longitude),
  };
}
