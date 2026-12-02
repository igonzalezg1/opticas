import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, filter, merge } from 'rxjs';
import { RealtimeEvents } from '../models/realtime';
import { FALLBACK_POLL_MS, REFETCH_DEBOUNCE_MS } from '../utils/realtime';
import { SessionKind } from './api-client';
import { Realtime } from './realtime';

/**
 * Vuelve a pedir lo que muestra una pantalla cuando llega alguno de los eventos (agrupados en
 * ~300 ms) o tras reconectar. Con el socket caído consulta cada 60 s como red de seguridad.
 * Se llama desde el constructor del componente.
 */
export function liveRefresh<K extends keyof RealtimeEvents>(
  kind: SessionKind,
  events: K[],
  refresh: () => unknown,
  accept: (event: RealtimeEvents[K]) => boolean = () => true,
): void {
  const realtime = inject(Realtime);
  const destroyRef = inject(DestroyRef);
  const status = realtime.status(kind);

  merge(
    ...events.map((type) => realtime.on(kind, type).pipe(filter((event) => accept(event)))),
    realtime.resync(kind),
  )
    .pipe(debounceTime(REFETCH_DEBOUNCE_MS), takeUntilDestroyed(destroyRef))
    .subscribe(() => void refresh());

  const timer = setInterval(() => {
    if (!document.hidden && status() !== 'online') void refresh();
  }, FALLBACK_POLL_MS);
  destroyRef.onDestroy(() => clearInterval(timer));
}
