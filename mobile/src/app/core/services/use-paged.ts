import { useCallback, useEffect, useRef, useState } from 'react';
import { Page } from '../models/models';
import { apiErrorMessage } from '../utils/format';

interface PagedState<T> {
  items: T[];
  total: number;
  /** Cargando la primera página (sin nada que mostrar todavía). */
  loading: boolean;
  /** Cargando la siguiente página, al llegar al final de la lista. */
  loadingMore: boolean;
  refreshing: boolean;
  /** Ya no hay más páginas. */
  done: boolean;
  error: string;
  /** Pide la siguiente página; si ya hay una en camino o no hay más, no hace nada. */
  loadMore: () => void;
  /** Vuelve a la primera página (jalar para refrescar). */
  refresh: () => Promise<void>;
  /** Vuelve a pedir las páginas ya cargadas sin mostrar carga ni perder el scroll infinito. */
  refreshAll: () => Promise<void>;
}

/**
 * Lista paginada por número de página para scroll infinito (equivalente a `Paged` de la web).
 * Cuando cambia `fetchPage` (p. ej. otra búsqueda) empieza de cero y descarta las respuestas que
 * lleguen de la consulta anterior.
 */
export function usePaged<T extends { id: number | string }>(
  fetchPage: (page: number) => Promise<Page<T>>
): PagedState<T> {
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  // En refs para que dos `onEndReached` seguidos no pidan la misma página dos veces.
  const currentPage = useRef(1);
  const hasMore = useRef(false);
  const busy = useRef(false);
  const generation = useRef(0);

  const applyPage = useCallback((page: Page<T>) => {
    currentPage.current = page.page;
    hasMore.current = page.page * page.limit < page.total && page.items.length > 0;
    setTotal(page.total);
    setDone(!hasMore.current);
    setError('');
  }, []);

  const loadFirst = useCallback(() => {
    const current = ++generation.current;
    busy.current = true;
    // Una página siguiente que siguiera en camino ya no cuenta.
    setLoadingMore(false);
    return fetchPage(1)
      .then((page) => {
        if (current !== generation.current) return;
        applyPage(page);
        setItems(page.items);
      })
      .catch((reason: unknown) => {
        if (current === generation.current) setError(apiErrorMessage(reason));
      })
      .finally(() => {
        if (current !== generation.current) return;
        busy.current = false;
        setLoading(false);
      });
  }, [fetchPage, applyPage]);

  useEffect(() => {
    setItems([]);
    setDone(false);
    setError('');
    setLoading(true);
    loadFirst();
  }, [loadFirst]);

  const loadMore = useCallback(() => {
    if (busy.current || !hasMore.current) return;
    const current = generation.current;
    busy.current = true;
    setLoadingMore(true);
    fetchPage(currentPage.current + 1)
      .then((page) => {
        if (current !== generation.current) return;
        applyPage(page);
        // Si alguien se dio de alta entre páginas podría repetirse uno: se queda el primero.
        setItems((previous) => {
          const seen = new Set(previous.map((item) => item.id));
          return [...previous, ...page.items.filter((item) => !seen.has(item.id))];
        });
      })
      .catch((reason: unknown) => {
        if (current === generation.current) setError(apiErrorMessage(reason));
      })
      .finally(() => {
        if (current !== generation.current) return;
        busy.current = false;
        setLoadingMore(false);
      });
  }, [fetchPage, applyPage]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    return loadFirst().finally(() => setRefreshing(false));
  }, [loadFirst]);

  const refreshAll = useCallback(async () => {
    if (busy.current) return;
    const current = ++generation.current;
    const pages = currentPage.current;
    busy.current = true;
    try {
      const results: Page<T>[] = [];
      for (let number = 1; number <= pages; number++) {
        const page = await fetchPage(number);
        if (current !== generation.current) return;
        results.push(page);
        if (page.page * page.limit >= page.total) break;
      }
      const seen = new Set<T['id']>();
      applyPage(results[results.length - 1]);
      setItems(
        results
          .flatMap((page) => page.items)
          .filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)))
      );
    } catch {
      // Se conserva lo que ya se ve; la próxima actualización lo reintenta.
    } finally {
      if (current === generation.current) busy.current = false;
    }
  }, [fetchPage, applyPage]);

  return {
    items,
    total,
    loading,
    loadingMore,
    refreshing,
    done,
    error,
    loadMore,
    refresh,
    refreshAll,
  };
}
