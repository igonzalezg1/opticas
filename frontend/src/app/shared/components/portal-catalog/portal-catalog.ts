import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { t, tCount } from '../../../core/i18n/i18n';
import { PRODUCT_GENDERS, PRODUCT_KINDS } from '../../../core/models/catalog';
import {
  CatalogFilters,
  ProductSort,
  PublicBranch,
  PublicLocation,
  PublicProduct,
} from '../../../core/models/portal';
import { PortalApi } from '../../../core/services/portal-api';
import { Paged } from '../../../core/services/paged';
import { parseAmount } from '../../../core/utils/catalog';
import {
  activeFilterCount,
  emptyFilters,
  filtersFromParams,
  filtersToParams,
  filtersToQuery,
} from '../../../core/utils/portal';
import { ErrorNote } from '../error-note/error-note';
import { Icon } from '../icon/icon';
import { Modal } from '../modal/modal';
import { PortalProductCard } from '../portal-product-card/portal-product-card';

const PAGE_SIZE = 12;

/** Buscador con filtros y resultados; todo vive en los parámetros de la URL. */
@Component({
  selector: 'app-portal-catalog',
  imports: [FormsModule, NgTemplateOutlet, ErrorNote, Icon, Modal, PortalProductCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './portal-catalog.html',
})
export class PortalCatalog {
  private readonly api = inject(PortalApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly t = t;
  protected readonly kinds = PRODUCT_KINDS.filter((kind) => kind !== 'service');
  protected readonly genders = PRODUCT_GENDERS;
  protected readonly sorts: ProductSort[] = ['recent', 'price_asc', 'price_desc'];

  readonly opticaSlug = input<string>();
  readonly branches = input<PublicBranch[]>([]);

  private readonly params = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  protected readonly filters = computed(() => filtersFromParams((key) => this.params().get(key)));
  protected readonly activeCount = computed(() => activeFilterCount(this.filters()));
  protected readonly hasFilters = computed(() => this.activeCount() > 0 || this.filters().q !== '');

  protected readonly list = new Paged<PublicProduct>();
  protected readonly locations = signal<PublicLocation[]>([]);
  protected readonly brands = signal<string[]>([]);
  protected readonly sheetOpen = signal(false);
  protected readonly cities = computed(
    () => this.locations().find((item) => item.state === this.filters().state)?.cities ?? [],
  );

  constructor() {
    effect(() => {
      const filters = this.filters();
      const slug = this.opticaSlug();
      const query = { ...filtersToQuery(filters), limit: PAGE_SIZE };
      if (slug) {
        this.list.load((page) => this.api.opticaProducts(slug, { ...query, page }));
      } else {
        this.list.load((page) => this.api.products({ ...query, page }));
      }
    });
    effect(() => {
      const slug = this.opticaSlug();
      if (slug) {
        this.api
          .opticaBrands(slug)
          .then((brands) => this.brands.set(brands))
          .catch(() => this.brands.set([]));
      } else {
        this.api
          .locations()
          .then((locations) => this.locations.set(locations))
          .catch(() => this.locations.set([]));
      }
    });
  }

  protected resultsLabel(): string {
    return tCount('portal.catalog.results', this.list.total());
  }

  protected set(patch: Partial<CatalogFilters>): void {
    const next = { ...this.filters(), ...patch };
    if (patch.state !== undefined && patch.state !== this.filters().state) next.city = '';
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: filtersToParams(next),
      queryParamsHandling: 'merge',
    });
  }

  protected clear(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: filtersToParams({ ...emptyFilters() }),
      queryParamsHandling: 'merge',
    });
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected price(event: Event): number | null {
    return parseAmount(this.text(event));
  }

  protected branchValue(event: Event): number | null {
    const value = Number(this.text(event));
    return value > 0 ? value : null;
  }

  protected submitSearch(event: Event, value: string): void {
    event.preventDefault();
    this.set({ q: value.trim() });
  }

  protected tCountResults(count: number): string {
    return tCount('portal.catalog.show', count);
  }
}
