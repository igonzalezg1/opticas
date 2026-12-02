import { afterNextRender, DestroyRef, ElementRef, inject, signal, Signal } from '@angular/core';

/** Ancho en px del elemento anfitrión, al día con su tamaño. Llamar en el constructor. */
export function hostWidth(): Signal<number> {
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const destroyRef = inject(DestroyRef);
  const width = signal(0);
  afterNextRender(() => {
    const observer = new ResizeObserver(() => width.set(Math.floor(element.clientWidth)));
    observer.observe(element);
    width.set(Math.floor(element.clientWidth));
    destroyRef.onDestroy(() => observer.disconnect());
  });
  return width.asReadonly();
}
