import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t, tCount } from '../../../core/i18n/i18n';
import { PublicOptica } from '../../../core/models/portal';
import { mediaUrl } from '../../../core/services/api-client';
import { cityLine } from '../../../core/utils/portal';
import { Avatar } from '../avatar/avatar';

@Component({
  selector: 'app-portal-optica-card',
  imports: [RouterLink, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <a [routerLink]="['/opticas', optica().slug]" class="card card-hover flex h-full flex-col p-5">
      <div class="flex items-center gap-3">
        @if (logo(); as src) {
          <img
            [src]="src"
            [alt]="t('portal.opticaCard.logoAlt', { name: optica().name })"
            class="size-12 shrink-0 rounded-xl border border-line bg-card object-contain"
            loading="lazy"
          />
        } @else {
          <app-avatar [name]="optica().name" [size]="48" [colorKey]="optica().name.length" />
        }
        <div class="min-w-0">
          <h3 class="truncate text-[17px] leading-6 font-semibold">{{ optica().name }}</h3>
          <p class="text-small truncate text-muted">{{ places() }}</p>
        </div>
      </div>
      @if (optica().description) {
        <p class="mt-4 line-clamp-2 text-[15px] text-muted">{{ optica().description }}</p>
      }
      <p class="text-small mt-auto pt-4 text-muted">{{ branches() }} · {{ products() }}</p>
    </a>
  `,
})
export class PortalOpticaCard {
  protected readonly t = t;

  readonly optica = input.required<PublicOptica>();

  protected readonly logo = computed(() => mediaUrl(this.optica().logoUrl));
  protected readonly places = computed(
    () => cityLine(this.optica().branches) || t('portal.opticaCard.noCity'),
  );
  protected readonly branches = computed(() =>
    tCount('portal.opticaCard.branches', this.optica().branches.length),
  );
  protected readonly products = computed(() =>
    tCount('portal.opticaCard.products', this.optica().productCount),
  );
}
