import { ChangeDetectionStrategy, Component } from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { PortalCatalog } from '../../../shared/components/portal-catalog/portal-catalog';

@Component({
  selector: 'app-portal-catalog-page',
  imports: [PortalCatalog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="container-z page-in pt-24 pb-16 lg:pt-28 lg:pb-24">
      <div class="mb-8 max-w-[640px]">
        <h1 class="h1">{{ t('portal.catalog.title') }}</h1>
        <p class="mt-3 text-[17px] text-muted">{{ t('portal.catalog.lead') }}</p>
      </div>
      <app-portal-catalog />
    </div>
  `,
})
export class PortalCatalogPage {
  protected readonly t = t;
}
