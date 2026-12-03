import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { t, tCount } from '../../core/i18n/i18n';
import { PRODUCT_KINDS, ProductKind, ProductView } from '../../core/models/catalog';
import { Branch } from '../../core/models/models';
import { mediaUrl } from '../../core/services/api-client';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { CatalogApi } from '../../core/services/catalog-api';
import { liveRefresh } from '../../core/services/live-refresh';
import { Paged } from '../../core/services/paged';
import { Toasts } from '../../core/services/toast';
import { stockLevel } from '../../core/utils/catalog';
import { apiErrorMessage } from '../../core/utils/format';
import { pesos } from '../../core/utils/mexico';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { StockChange, StockDialog, StockMode } from './stock-dialog';

@Component({
  selector: 'app-inventory-list',
  imports: [FormsModule, RouterLink, ErrorNote, Icon, StockDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './inventory-list.html',
})
export class InventoryListPage {
  private readonly catalog = inject(CatalogApi);
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly pesos = pesos;
  protected readonly stockLevel = stockLevel;
  protected readonly kinds = PRODUCT_KINDS;

  protected readonly canEdit = computed(() => this.auth.user()?.role === 'owner');
  protected readonly canMoveStock = computed(() =>
    ['owner', 'seller'].includes(this.auth.user()?.role ?? ''),
  );
  protected readonly search = signal('');
  protected readonly kind = signal<ProductKind | ''>('');
  protected readonly onlyPublished = signal(false);
  protected readonly onlyLowStock = signal(false);
  protected readonly branchId = signal<number | null>(null);
  protected readonly branches = signal<Branch[]>([]);
  protected readonly branchesReady = signal(false);
  protected readonly lowStockCount = signal(0);
  protected readonly list = new Paged<ProductView>();
  protected readonly loadError = signal('');
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly dialogMode = signal<StockMode | null>(null);
  protected readonly dialogProduct = signal<ProductView | null>(null);
  protected readonly busyId = signal<number | null>(null);

  protected readonly lockedBranch = computed(() => this.auth.user()?.branchId != null);
  protected readonly hasFilters = computed(
    () => !!(this.search() || this.kind() || this.onlyPublished() || this.onlyLowStock()),
  );
  protected readonly dialogStocks = computed(() => {
    const product = this.dialogProduct();
    return product ? [product.stock] : [];
  });

  constructor() {
    void this.loadBranches();
    liveRefresh(
      'panel',
      ['stock.updated'],
      () => {
        void this.list.refreshAll();
        void this.refreshLowStock();
      },
      (event) => this.branchId() === null || event.branchId === this.branchId(),
    );
    effect(() => {
      if (!this.branchesReady()) return;
      const query = {
        q: this.search() || undefined,
        kind: this.kind() || undefined,
        published: this.onlyPublished() ? true : undefined,
        lowStock: this.onlyLowStock() ? true : undefined,
        branchId: this.branchId() ?? undefined,
        limit: 20,
      };
      this.list.load((page) => this.catalog.products({ ...query, page }));
    });
    effect(() => {
      if (!this.branchesReady()) return;
      const branchId = this.branchId() ?? undefined;
      this.catalog
        .lowStock(branchId)
        .then((items) => this.lowStockCount.set(items.length))
        .catch(() => this.lowStockCount.set(0));
    });
  }

  private async loadBranches(): Promise<void> {
    try {
      const branches = (await this.api.branches()).filter((branch) => branch.active);
      this.branches.set(branches);
      this.branchId.set(this.auth.user()?.branchId ?? branches[0]?.id ?? null);
    } catch (reason) {
      this.loadError.set(apiErrorMessage(reason));
    } finally {
      this.branchesReady.set(true);
    }
  }

  private async refreshLowStock(): Promise<void> {
    try {
      this.lowStockCount.set((await this.catalog.lowStock(this.branchId() ?? undefined)).length);
    } catch {
      // El contador es accesorio.
    }
  }

  protected lowStockLabel(): string {
    return tCount('inventory.lowStockNote', this.lowStockCount());
  }

  protected image(product: ProductView): string | null {
    return mediaUrl(product.images[0]?.url);
  }

  protected subtitle(product: ProductView): string {
    return [product.brand, product.model, product.color].filter(Boolean).join(' · ');
  }

  protected onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value.trim();
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.search.set(value), 300);
  }

  protected clearFilters(): void {
    this.search.set('');
    this.kind.set('');
    this.onlyPublished.set(false);
    this.onlyLowStock.set(false);
  }

  protected openDialog(product: ProductView, mode: StockMode): void {
    this.dialogProduct.set(product);
    this.dialogMode.set(mode);
  }

  protected closeDialog(): void {
    this.dialogMode.set(null);
  }

  protected onStockSaved(change: StockChange): void {
    const product = this.dialogProduct();
    this.dialogMode.set(null);
    if (!product) return;
    const mine = change.results.find((result) => result.branchId === this.branchId());
    if (mine) {
      this.list.items.update((items) =>
        items.map((item) =>
          item.id === product.id
            ? {
                ...item,
                stock: {
                  branchId: mine.branchId,
                  quantity: mine.quantity,
                  reserved: mine.reserved,
                  available: mine.available,
                  minQuantity: mine.minQuantity,
                },
              }
            : item,
        ),
      );
    }
    this.toasts.success(
      t(
        change.mode === 'transfer' ? 'inventory.toasts.transferred' : 'inventory.toasts.stockSaved',
      ),
    );
    this.catalog
      .lowStock(this.branchId() ?? undefined)
      .then((items) => this.lowStockCount.set(items.length))
      .catch(() => undefined);
  }

  protected async togglePublished(product: ProductView): Promise<void> {
    if (this.busyId() !== null) return;
    this.busyId.set(product.id);
    try {
      const updated = await this.catalog.updateProduct(product.id, {
        published: !product.published,
      });
      this.list.items.update((items) =>
        items.map((item) =>
          item.id === product.id ? { ...item, published: updated.published } : item,
        ),
      );
      this.toasts.success(
        t(updated.published ? 'inventory.toasts.published' : 'inventory.toasts.unpublished'),
      );
    } catch (reason) {
      this.toasts.error(apiErrorMessage(reason));
    } finally {
      this.busyId.set(null);
    }
  }
}
