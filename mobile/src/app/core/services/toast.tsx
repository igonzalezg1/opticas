import { createContext, ReactNode, useContext, useMemo, useRef, useState } from 'react';

export type ToastKind = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

interface Toasts {
  success(message: string): void;
  error(message: string): void;
  info(message: string): void;
  dismiss(id: number): void;
}

const DURATION_MS = 4500;

const ToastListContext = createContext<Toast[]>([]);
const ToastsContext = createContext<Toasts | null>(null);

export function ToastsProvider({ children }: { children: ReactNode }) {
  const nextId = useRef(1);
  const [list, setList] = useState<Toast[]>([]);

  const toasts = useMemo<Toasts>(() => {
    const dismiss = (id: number) => setList((items) => items.filter((toast) => toast.id !== id));
    const show = (kind: ToastKind, message: string) => {
      const id = nextId.current++;
      setList((items) => [...items, { id, kind, message }]);
      setTimeout(() => dismiss(id), DURATION_MS);
    };
    return {
      success: (message) => show('success', message),
      error: (message) => show('error', message),
      info: (message) => show('info', message),
      dismiss,
    };
  }, []);

  return (
    <ToastsContext.Provider value={toasts}>
      <ToastListContext.Provider value={list}>{children}</ToastListContext.Provider>
    </ToastsContext.Provider>
  );
}

/** Las funciones son estables: usarlas no vuelve a pintar el componente con cada aviso. */
export function useToasts(): Toasts {
  const toasts = useContext(ToastsContext);
  if (!toasts) throw new Error('useToasts requiere <ToastsProvider>');
  return toasts;
}

export function useToastList(): Toast[] {
  return useContext(ToastListContext);
}
