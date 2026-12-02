import { DOCUMENT, effect, inject, Injectable, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'nitido.theme';
/** Color de la barra del navegador en teléfono: el del encabezado de cada modo. */
const BAR_COLOR: Record<ThemeMode, string> = { light: '#1a1040', dark: '#100b22' };

function initialMode(): ThemeMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Sin almacenamiento se sigue la preferencia del sistema.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Modo claro u oscuro: el que eligió la persona o, la primera vez, el de su sistema. */
@Injectable({ providedIn: 'root' })
export class Theme {
  private readonly document = inject(DOCUMENT);

  readonly mode = signal<ThemeMode>(initialMode());

  constructor() {
    effect(() => {
      const mode = this.mode();
      this.document.documentElement.dataset['theme'] = mode;
      this.document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', BAR_COLOR[mode]);
    });
  }

  toggle(): void {
    const next = this.mode() === 'dark' ? 'light' : 'dark';
    this.mode.set(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Sin almacenamiento el modo dura lo que la pestaña.
    }
  }
}
