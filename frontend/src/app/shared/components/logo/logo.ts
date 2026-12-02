import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { product } from '../../../core/product/product';
import { Theme } from '../../../core/theme/theme';

/** Logo provisional: una lente con su reflejo y el nombre. */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center gap-2.5' },
  template: `
    <svg viewBox="0 0 32 32" aria-hidden="true" class="size-8 shrink-0">
      <circle cx="16" cy="16" r="11" fill="none" stroke-width="3.5" class="stroke-accent" />
      <circle cx="20" cy="12" r="2.5" [class]="light() ? 'fill-white' : 'fill-brand'" />
    </svg>
    <span
      class="text-[22px] leading-none font-extrabold tracking-[-0.03em]"
      [class]="light() ? 'text-white' : 'text-brand'"
    >
      {{ name }}
    </span>
  `,
})
export class Logo {
  readonly onDark = input(false);
  protected readonly name = product.name;

  private readonly theme = inject(Theme);
  /** Versión clara: sobre fondo oscuro o con la interfaz en modo oscuro. */
  protected readonly light = computed(() => this.onDark() || this.theme.mode() === 'dark');
}
