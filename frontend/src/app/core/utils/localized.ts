import { t } from '../i18n/i18n';

export const camel = (value: string) => value.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());

/**
 * Los textos de estas utilidades viven en constantes de módulo, pero deben seguir el idioma
 * activo: cada propiedad es un getter que llama a `t()` al leerse, no al definirse.
 */

/** `{ valor: texto }` con la clave `<prefix>.<valor>[.<field>]` del diccionario. */
export function labelMap<K extends string>(
  prefix: string,
  keys: readonly K[],
  field?: string,
): Record<K, string> {
  const map = {} as Record<K, string>;
  for (const key of keys) {
    const path = `${prefix}.${camel(key)}${field ? `.${field}` : ''}`;
    Object.defineProperty(map, key, { get: () => t(path), enumerable: true });
  }
  return map;
}

/** Copia de `base` con cada campo de `keys` como getter hacia esa clave del diccionario. */
export function withText<T extends object, F extends string>(
  base: T,
  keys: Record<F, string>,
): T & Record<F, string> {
  const result = { ...base } as T & Record<F, string>;
  for (const [field, key] of Object.entries<string>(keys)) {
    Object.defineProperty(result, field, { get: () => t(key), enumerable: true });
  }
  return result;
}

/** Lista de opciones con `value` y textos en `<prefix>.<value>.<field>`. */
export function options<T extends { value: string }, F extends string>(
  prefix: string,
  items: readonly T[],
  fields: readonly F[],
): (T & Record<F, string>)[] {
  return items.map((item) =>
    withText(
      item,
      Object.fromEntries(
        fields.map((field) => [field, `${prefix}.${camel(item.value)}.${field}`]),
      ) as Record<F, string>,
    ),
  );
}
