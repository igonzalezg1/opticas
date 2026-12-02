import { useEffect, useRef } from 'react';
import { RealtimeEvents } from '../models/realtime';
import { FALLBACK_POLL_MS, REFETCH_DEBOUNCE_MS } from '../utils/realtime';
import { realtime } from './realtime';
import { useScreenActive } from '../../shared/components/reservation-chat/use-screen-active';

/**
 * Vuelve a pedir lo que muestra una pantalla cuando llega alguno de los eventos (agrupados en
 * ~300 ms), tras reconectar o al volver a enfocarla. Con el socket caído consulta cada 60 s.
 */
export function useLiveRefresh<K extends keyof RealtimeEvents>(
  events: K[],
  refresh: () => unknown,
  accept: (event: RealtimeEvents[K]) => boolean = () => true
): void {
  const active = useScreenActive();
  const latestRefresh = useRef(refresh);
  const latestAccept = useRef(accept);
  latestRefresh.current = refresh;
  latestAccept.current = accept;
  const key = events.join('|');

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => latestRefresh.current(), REFETCH_DEBOUNCE_MS);
    };
    const stops = key
      .split('|')
      .filter(Boolean)
      .map((type) =>
        realtime.on(type, (data) => {
          if (latestAccept.current(data as RealtimeEvents[K])) schedule();
        })
      );
    stops.push(realtime.onResync(schedule));
    const poll = setInterval(() => {
      if (realtime.status !== 'online') latestRefresh.current();
    }, FALLBACK_POLL_MS);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      stops.forEach((stop) => stop());
    };
  }, [active, key]);

  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current) latestRefresh.current();
    wasActive.current = active;
  }, [active]);
}
