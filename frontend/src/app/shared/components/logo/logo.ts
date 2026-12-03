import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { product } from '../../../core/product/product';
import { Theme } from '../../../core/theme/theme';

/** Logo de Nítido. Las dos versiones se cargan desde el inicio para que el cambio no parpadee. */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center' },
  template: `
    <img
      src="img/logo-on-light.webp"
      [alt]="name"
      width="480"
      height="125"
      class="h-9 w-auto"
      [class.hidden]="light()"
    />
    <img
      src="img/logo-on-dark.webp"
      [alt]="name"
      width="480"
      height="125"
      class="h-9 w-auto"
      [class.hidden]="!light()"
    />
  `,
})
export class Logo {
  readonly onDark = input(false);
  protected readonly name = product.name;

  private readonly theme = inject(Theme);
  /** Versión clara: sobre fondo oscuro o con la interfaz en modo oscuro. */
  protected readonly light = computed(() => this.onDark() || this.theme.mode() === 'dark');
}
