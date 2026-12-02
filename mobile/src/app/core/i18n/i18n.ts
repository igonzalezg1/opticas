import { es } from '../../i18n/es';

export type Params = Record<string, string | number>;

/**
 * Texto de `src/app/i18n/es`. Nítido es de alcance nacional y solo habla español de México; los
 * textos viven en diccionarios para que la web y la app (`mobile/src/app/i18n/es`) usen
 * exactamente los mismos.
 */
export function t(key: string, params?: Params): string {
  let node: unknown = es;
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  if (typeof node !== 'string') return key;
  return node.replace(/{{\s*(\w+)\s*}}/g, (_, name: string) => String(params?.[name] ?? ''));
}

/** Elige `<key>.one` u `<key>.other` según `count`, que también llega como `{{ count }}`. */
export function tCount(key: string, count: number, params?: Params): string {
  return t(`${key}.${count === 1 ? 'one' : 'other'}`, { ...params, count });
}

/** Configuración regional para `Intl`. */
export function locale(): string {
  return 'es-MX';
}
