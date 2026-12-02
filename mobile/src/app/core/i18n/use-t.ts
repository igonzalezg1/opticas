import { t } from './i18n';

/** `t` para componentes. Solo hay español, así que no hay nada que escuchar. */
export function useT(): typeof t {
  return t;
}
