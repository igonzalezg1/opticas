import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import {
  MovementView,
  ProductView,
  STOCK_MOVEMENT_TYPES,
  StockMovementType,
} from '../../core/models/catalog';
import { Branch } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { CatalogApi } from '../../core/services/catalog-api';
import { Paged } from '../../core/services/paged';
import { sessionWhen } from '../../core/utils/dates';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';

@Component({
  selector: 'app-inventory-movements',
  imports: [FormsModule, RouterLink, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './movements.html',
})
export class InventoryMovementsPage {
  private readonly catalog = inject(CatalogApi);
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly t = t;
  protected readonly types = STOCK_MOVEMENT_TYPES;

  private readonly initial = inject(ActivatedRoute).snapshot.queryParamMap;
  protected readonly branches = signal<Branch[]>([]);
  protected readonly ready = signal(false);
  protected readonly branchId = signal<number | null>(null);
  protected readonly type = signal<StockMovementType | ''>('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly productId = signal<number | null>(
    Number(this.initial.get('productId')) > 0 ? Number(this.initial.get('productId')) : null,
  );
  protected readonly productName = signal('');
  protected readonly productQuery = signal('');
  protected readonly suggestions = signal<ProductView[]>([]);
  protected readonly list = new Paged<MovementView>();
  protected readonly lockedBranch = computed(() => this.auth.user()?.branchId != null);
  protected readonly timezones = computed(
    () => new Map(this.branches().map((branch) => [branch.id, branch.timezone])),
  );
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    void this.init();
    effect(() => {
      if (!this.ready()) return;
      const query = {
        branchId: this.branchId() ?? undefined,
        type: this.type() || undefined,
        from: this.from() || undefined,
        to: this.to() || undefined,
        productId: this.productId() ?? undefined,
        limit: 30,
      };
      this.list.load((page) => this.catalog.movements({ ...query, page }));
    });
  }

  private async init(): Promise<void> {
    try {
      this.branches.set(await this.api.branches());
      const mine = this.auth.user()?.branchId;
      if (mine != null) this.branchId.set(mine);
      const id = this.productId();
      if (id !== null) {
        this.productName.set((await this.catalog.product(id)).name);
      }
    } catch {
      this.productId.set(null);
    } finally {
      this.ready.set(true);
    }
  }

  protected when(movement: MovementView): string {
    return sessionWhen(
      movement.createdAt,
      this.timezones().get(movement.branchId) ?? 'America/Mexico_City',
    );
  }

  protected branchName(id: number): string {
    return this.branches().find((branch) => branch.id === id)?.name ?? '';
  }

  protected signed(quantity: number): string {
    return quantity > 0 ? `+${quantity}` : String(quantity);
  }

  protected onProductSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value.trim();
    this.productQuery.set(value);
    clearTimeout(this.searchTimer);
    if (value.length < 2) {
      this.suggestions.set([]);
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.catalog
        .products({ q: value, limit: 6 })
        .then((page) => this.suggestions.set(page.items))
        .catch(() => this.suggestions.set([]));
    }, 250);
  }

  protected pickProduct(product: ProductView): void {
    this.productId.set(product.id);
    this.productName.set(product.name);
    this.productQuery.set('');
    this.suggestions.set([]);
  }

  protected clearProduct(): void {
    this.productId.set(null);
    this.productName.set('');
  }
}
