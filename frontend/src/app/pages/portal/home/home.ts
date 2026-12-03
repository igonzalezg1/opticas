import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { t } from '../../../core/i18n/i18n';
import { PRODUCT_KINDS } from '../../../core/models/catalog';
import { PublicLocation, PublicOptica, PublicProduct } from '../../../core/models/portal';
import { PortalApi } from '../../../core/services/portal-api';
import { apiErrorMessage } from '../../../core/utils/format';
import { Art } from '../../../shared/components/art/art';
import { ErrorNote } from '../../../shared/components/error-note/error-note';
import { Icon } from '../../../shared/components/icon/icon';
import { PortalOpticaCard } from '../../../shared/components/portal-optica-card/portal-optica-card';
import { PortalProductCard } from '../../../shared/components/portal-product-card/portal-product-card';

@Component({
  selector: 'app-portal-home',
  imports: [FormsModule, RouterLink, Art, ErrorNote, Icon, PortalOpticaCard, PortalProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
})
export class PortalHomePage {
  private readonly api = inject(PortalApi);
  private readonly router = inject(Router);
  protected readonly t = t;
  protected readonly kinds = PRODUCT_KINDS.filter((kind) => kind !== 'service');
  protected readonly stepKeys = ['search', 'account', 'reserve', 'visit'] as const;

  protected q = '';
  protected kind = '';
  protected readonly state = signal('');
  protected city = '';

  protected readonly locations = signal<PublicLocation[]>([]);
  protected readonly products = signal<PublicProduct[]>([]);
  protected readonly opticas = signal<PublicOptica[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly cities = computed(
    () => this.locations().find((item) => item.state === this.state())?.cities ?? [],
  );

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [locations, products, opticas] = await Promise.all([
        this.api.locations(),
        this.api.products({ limit: 8 }),
        this.api.opticas({ limit: 6 }),
      ]);
      this.locations.set(locations);
      this.products.set(products.items);
      this.opticas.set(opticas.items);
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected onState(code: string): void {
    this.state.set(code);
    this.city = '';
  }

  protected search(): void {
    void this.router.navigate(['/lentes'], {
      queryParams: {
        q: this.q.trim() || null,
        kind: this.kind || null,
        state: this.state() || null,
        city: this.state() ? this.city || null : null,
      },
    });
  }
}
