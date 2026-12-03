import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t, tCount } from '../../../core/i18n/i18n';
import { PublicProduct } from '../../../core/models/portal';
import { mediaUrl } from '../../../core/services/api-client';
import { pesos } from '../../../core/utils/mexico';
import { productAvailability, productTitle } from '../../../core/utils/portal';
import { Icon } from '../icon/icon';
import { PortalStock } from '../portal-stock/portal-stock';

@Component({
  selector: 'app-portal-product-card',
  imports: [RouterLink, Icon, PortalStock],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <a
      [routerLink]="['/lentes', product().id]"
      class="card card-hover block h-full overflow-hidden"
    >
      <div class="relative aspect-[4/3] bg-surface">
        @if (product().tryOn.ready) {
          <span
            class="absolute top-3 left-3 flex items-center gap-1 rounded-full bg-brand px-2.5 py-1 text-[12px] font-bold text-white shadow-sm"
          >
            <app-icon name="face-smile" class="size-4" />
            {{ t('portal.card.tryOn') }}
          </span>
        }
        @if (cover(); as src) {
          <img
            [src]="src"
            [alt]="t('portal.card.photoAlt', { name: heading(), optica: product().optica.name })"
            loading="lazy"
            class="size-full object-cover"
          />
        } @else {
          <div class="flex size-full items-center justify-center text-subtle">
            <app-icon name="photo" class="size-10" />
          </div>
        }
      </div>
      <div class="p-4">
        <p class="over-label truncate">{{ overline() }}</p>
        <h3 class="mt-1 line-clamp-2 text-[16px] leading-snug font-semibold">
          {{ product().name }}
        </h3>
        <p class="mt-2 text-[18px] leading-6 font-bold tabular-nums">
          {{ pesos(product().price) }}
        </p>
        <p class="text-small mt-2 truncate text-muted">{{ place() }}</p>
        <app-portal-stock
          class="mt-3"
          [status]="availability()"
          [available]="product().totalAvailable"
        />
      </div>
    </a>
  `,
})
export class PortalProductCard {
  protected readonly t = t;
  protected readonly pesos = pesos;

  readonly product = input.required<PublicProduct>();
  /** Oculta el nombre de la óptica cuando la lista ya es de una sola. */
  readonly showOptica = input(true);

  protected readonly cover = computed(() => mediaUrl(this.product().images[0]?.url));
  protected readonly heading = computed(() => productTitle(this.product()));
  protected readonly availability = computed(() => productAvailability(this.product()));
  protected readonly overline = computed(() => {
    const { brand, model, kind } = this.product();
    return [brand, model].filter(Boolean).join(' · ') || t(`portal.kinds.${kind}`);
  });
  protected readonly place = computed(() => {
    const product = this.product();
    const branches = product.availability.filter((item) => item.status !== 'out');
    const branch = branches.length === 1 ? ` · ${branches[0].branchName}` : '';
    return this.showOptica()
      ? `${product.optica.name}${branch}`
      : branches.length === 1
        ? branches[0].branchName
        : tCount('portal.card.branches', branches.length);
  });
}
