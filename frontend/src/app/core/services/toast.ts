import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

const DURATION_MS = 4500;

@Injectable({ providedIn: 'root' })
export class Toasts {
  private nextId = 1;
  private readonly list = signal<Toast[]>([]);
  readonly toasts = this.list.asReadonly();

  success(message: string): void {
    this.show('success', message);
  }

  error(message: string): void {
    this.show('error', message);
  }

  info(message: string): void {
    this.show('info', message);
  }

  dismiss(id: number): void {
    this.list.update((toasts) => toasts.filter((toast) => toast.id !== id));
  }

  private show(kind: ToastKind, message: string): void {
    const id = this.nextId++;
    // El mismo aviso repetido reemplaza al anterior: apilados tapan los botones en teléfono.
    this.list.update((toasts) => [
      ...toasts.filter((toast) => toast.kind !== kind || toast.message !== message),
      { id, kind, message },
    ]);
    setTimeout(() => this.dismiss(id), DURATION_MS);
  }
}
