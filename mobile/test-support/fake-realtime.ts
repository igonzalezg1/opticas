import { useEffect, useRef } from 'react';

type Handler = (data: unknown) => void;

class FakeChannel {
  status: 'offline' | 'connecting' | 'online' = 'online';
  private readonly handlers = new Map<string, Set<Handler>>();
  private readonly resyncs = new Set<() => void>();

  on(type: string, handler: Handler): () => void {
    const set = this.handlers.get(type) ?? new Set<Handler>();
    set.add(handler);
    this.handlers.set(type, set);
    return () => set.delete(handler);
  }

  onResync(handler: () => void): () => void {
    this.resyncs.add(handler);
    return () => this.resyncs.delete(handler);
  }

  onStatus(): () => void {
    return () => undefined;
  }

  emit(type: string, data: unknown): void {
    this.handlers.get(type)?.forEach((handler) => handler(data));
  }

  emitResync(): void {
    this.resyncs.forEach((handler) => handler());
  }
}

export const realtime = new FakeChannel();

export function useRealtime(type: string, handler: Handler): void {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => realtime.on(type, (data) => latest.current(data)), [type]);
}

export function useRealtimeResync(handler: () => void): void {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => realtime.onResync(() => latest.current()), []);
}

export const useRealtimeStatus = () => realtime.status;
export const useRealtimeConnection = () => undefined;
