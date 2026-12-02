import { signal } from '@angular/core';
import { Page } from '../models/models';
import { apiErrorMessage } from '../utils/format';

/**
 * Lista paginada (equivalente a `usePaged` de la app). `load(fetchPage)` empieza de cero con
 * otra consulta (p. ej. otra búsqueda) y descarta las respuestas de la anterior; `loadMore()`
 * pide la siguiente página.
 *
 *   readonly list = new Paged<Patient>();
 *   constructor() { effect(() => { const q = this.search(); this.list.load((page) => api.patients({ q, page })); }); }
 *
 * En la plantilla: `list.items()`, `list.total()`, `list.loading()`, `list.done()` y un botón o
 * un `(appInView)` que llame a `list.loadMore()`.
 */
export class Paged<T extends { id: number | string }> {
  readonly items = signal<T[]>([]);
  readonly total = signal(0);
  /** Cargando la primera página (sin nada que mostrar todavía). */
  readonly loading = signal(true);
  readonly loadingMore = signal(false);
  /** Ya no hay más páginas. */
  readonly done = signal(false);
  readonly error = signal('');

  private fetchPage: ((page: number) => Promise<Page<T>>) | null = null;
  private page = 1;
  private busy = false;
  private generation = 0;

  load(fetchPage: (page: number) => Promise<Page<T>>): Promise<void> {
    this.fetchPage = fetchPage;
    this.items.set([]);
    this.done.set(false);
    this.error.set('');
    this.loading.set(true);
    return this.first();
  }

  /** Vuelve a pedir la primera página sin vaciar la lista mientras llega. */
  refresh(): Promise<void> {
    return this.fetchPage ? this.first() : Promise.resolve();
  }

  /** Vuelve a pedir todas las páginas ya cargadas, para actualizar sin perder el «Ver más». */
  async refreshAll(): Promise<void> {
    const fetchPage = this.fetchPage;
    if (!fetchPage || this.busy) return;
    const current = ++this.generation;
    const pages = this.page;
    this.busy = true;
    try {
      const results: Page<T>[] = [];
      for (let number = 1; number <= pages; number++) {
        const page = await fetchPage(number);
        if (current !== this.generation) return;
        results.push(page);
        if (page.page * page.limit >= page.total) break;
      }
      const last = results[results.length - 1];
      const seen = new Set<T['id']>();
      const items = results
        .flatMap((page) => page.items)
        .filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)));
      this.apply(last, items);
    } catch {
      // Se conserva lo que ya se ve; la próxima actualización lo reintenta.
    } finally {
      if (current === this.generation) this.busy = false;
    }
  }

  private apply(page: Page<T>, items: T[]): void {
    this.page = page.page;
    this.total.set(page.total);
    this.items.set(items);
    this.done.set(page.page * page.limit >= page.total || page.items.length === 0);
    this.error.set('');
  }

  private async first(): Promise<void> {
    const current = ++this.generation;
    this.busy = true;
    this.loadingMore.set(false);
    try {
      const page = await this.fetchPage!(1);
      if (current !== this.generation) return;
      this.apply(page, page.items);
    } catch (reason) {
      if (current === this.generation) this.error.set(apiErrorMessage(reason));
    } finally {
      if (current === this.generation) {
        this.busy = false;
        this.loading.set(false);
      }
    }
  }

  async loadMore(): Promise<void> {
    if (this.busy || this.done() || !this.fetchPage) return;
    const current = this.generation;
    this.busy = true;
    this.loadingMore.set(true);
    try {
      const page = await this.fetchPage(this.page + 1);
      if (current !== this.generation) return;
      // Si alguien se dio de alta entre páginas podría repetirse uno: se queda el primero.
      const seen = new Set(this.items().map((item) => item.id));
      this.apply(page, [...this.items(), ...page.items.filter((item) => !seen.has(item.id))]);
    } catch (reason) {
      if (current === this.generation) this.error.set(apiErrorMessage(reason));
    } finally {
      if (current === this.generation) {
        this.busy = false;
        this.loadingMore.set(false);
      }
    }
  }
}
