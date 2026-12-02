import { Directive, ElementRef, inject, OnDestroy, output } from '@angular/core';

/**
 * Avisa cada vez que el elemento entra a la vista; sirve de centinela al final de una lista para
 * pedir la siguiente página:
 *
 *   @if (!list.done()) { <div (appInView)="list.loadMore()"></div> }
 */
@Directive({ selector: '[appInView]' })
export class InView implements OnDestroy {
  readonly appInView = output<void>();

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private timer: ReturnType<typeof setTimeout> | undefined;

  private readonly observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      this.appInView.emit();
      // Si tras cargar sigue a la vista, el observador no volvería a avisar: se reinicia.
      this.observer.unobserve(this.element);
      this.timer = setTimeout(() => this.observer.observe(this.element), 400);
    },
    { rootMargin: '200px' },
  );

  constructor() {
    this.observer.observe(this.element);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
    this.observer.disconnect();
  }
}
