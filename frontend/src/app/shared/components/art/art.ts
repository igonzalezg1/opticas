import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const ART = {
  'mascota-3d': { width: 701, height: 760 },
  mascota: { width: 624, height: 640 },
  lentes: { width: 760, height: 475 },
  optica: { width: 840, height: 646 },
  apartado: { width: 569, height: 760 },
};

export type ArtName = keyof typeof ART;

/** Ilustración decorativa de marca (`public/img/3d`): AVIF con respaldo en WebP. */
@Component({
  selector: 'app-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pointer-events-none block select-none', 'aria-hidden': 'true' },
  template: `
    <picture class="contents">
      <source [srcset]="'img/3d/' + name() + '.avif'" type="image/avif" />
      <img
        [src]="'img/3d/' + name() + '.webp'"
        alt=""
        [width]="size().width"
        [height]="size().height"
        [attr.loading]="eager() ? 'eager' : 'lazy'"
        [attr.fetchpriority]="eager() ? 'high' : null"
        decoding="async"
        [class]="imgClass()"
      />
    </picture>
  `,
})
export class Art {
  readonly name = input.required<ArtName>();
  /** Para la pieza que se ve sin hacer scroll. */
  readonly eager = input(false);
  readonly imgClass = input('block h-auto w-full');

  protected readonly size = computed(() => ART[this.name()]);
}
