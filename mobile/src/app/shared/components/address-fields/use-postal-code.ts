import { useCallback, useRef, useState } from 'react';
import { useT } from '../../../core/i18n/use-t';
import { PostalCodeInfo } from '../../../core/models/models';
import { api } from '../../../core/services/api';

/**
 * Consulta de un código postal para llenar un domicilio. `lookUp` devuelve lo encontrado, o
 * `null` si no existe o si ya se escribió otro código mientras llegaba la respuesta.
 */
export function usePostalCode() {
  const t = useT();
  const [neighborhoods, setNeighborhoods] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const latest = useRef('');

  const reset = useCallback(() => {
    latest.current = '';
    setNeighborhoods([]);
    setNote('');
  }, []);

  /** Con `quiet` no se avisa nada: sirve para traer las colonias de un domicilio ya guardado. */
  const lookUp = useCallback(
    async (code: string, quiet = false): Promise<PostalCodeInfo | null> => {
      latest.current = code;
      if (!quiet) setNote(t('location.searching'));
      try {
        const info = await api.postalCode(code);
        if (latest.current !== code) return null;
        setNeighborhoods(info.neighborhoods);
        setNote('');
        return info;
      } catch {
        if (latest.current !== code) return null;
        setNeighborhoods([]);
        setNote(quiet ? '' : t('location.notFound'));
        return null;
      }
    },
    [t]
  );

  return { neighborhoods, note, lookUp, reset };
}
