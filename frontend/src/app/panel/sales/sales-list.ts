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
import { SaleListQuery, SaleSummary } from '../../core/models/money';
import { Branch, StaffOption } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { MoneyApi } from '../../core/services/money-api';
import { liveRefresh } from '../../core/services/live-refresh';
import { Paged } from '../../core/services/paged';
import { formatPhone, pesos } from '../../core/utils/mexico';
import { can, formatDateTime } from '../../core/utils/money';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { SaleStatusBadge } from '../../shared/components/sale-status/sale-status';

type StatusFilter = 'all' | 'quote' | 'balance' | 'paid' | 'cancelled';
const STATUS_FILTERS: StatusFilter[] = ['all', 'quote', 'balance', 'paid', 'cancelled'];

/** Ventas de la óptica con filtros por estado, fechas, vendedor, sucursal y folio. */
@Component({
  selector: 'app-sales-list',
  imports: [FormsModule, RouterLink, ErrorNote, Icon, SaleStatusBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sales-list.html',
})
export class SalesListPage {
  private readonly api = inject(MoneyApi);
  private readonly coreApi = inject(Api);
  private readonly auth = inject(Auth);

  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly pesos = pesos;
  protected readonly formatPhone = formatPhone;
  protected readonly statusFilters = STATUS_FILTERS;

  protected readonly list = new Paged<SaleSummary>();
  protected readonly canSell = computed(() => can(this.auth.user()?.role, 'sell'));

  protected readonly status = signal<StatusFilter>('all');
  protected readonly search = signal('');
  protected readonly debouncedSearch = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly sellerId = signal<number | null>(null);
  protected readonly branchId = signal<number | null>(null);

  protected readonly branches = signal<Branch[]>([]);
  protected readonly staff = signal<StaffOption[]>([]);
  protected readonly showBranchFilter = computed(
    () => this.auth.user()?.branchId == null && this.branches().length > 1,
  );
  protected readonly filtered = computed(
    () =>
      this.status() !== 'all' ||
      !!this.debouncedSearch() ||
      !!this.from() ||
      !!this.to() ||
      this.sellerId() !== null ||
      this.branchId() !== null,
  );

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    void this.loadFilters();
    liveRefresh('panel', ['sale.updated'], () => void this.list.refresh());
    effect(() => {
      const query = this.query();
      void this.list.load((page) => this.api.sales({ ...query, page, limit: 20 }));
    });
  }

  private readonly query = computed<SaleListQuery>(() => {
    const status = this.status();
    return {
      ...(status === 'balance' ? { withBalance: true } : {}),
      ...(status === 'quote' || status === 'paid' || status === 'cancelled' ? { status } : {}),
      q: this.debouncedSearch(),
      from: this.from(),
      to: this.to(),
      sellerId: this.sellerId() ?? undefined,
      branchId: this.branchId() ?? undefined,
    };
  });

  private async loadFilters(): Promise<void> {
    try {
      const [branches, staff] = await Promise.all([
        this.coreApi.branches(),
        this.coreApi.staffOptions(),
      ]);
      this.branches.set(branches.filter((branch) => branch.active));
      this.staff.set(
        staff.filter((member) => ['owner', 'seller', 'cashier'].includes(member.role)),
      );
    } catch {
      this.branches.set([]);
    }
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.debouncedSearch.set(value.trim()), 300);
  }

  protected clearFilters(): void {
    this.status.set('all');
    this.search.set('');
    this.debouncedSearch.set('');
    this.from.set('');
    this.to.set('');
    this.sellerId.set(null);
    this.branchId.set(null);
  }

  protected when(sale: SaleSummary): string {
    const zone = this.branches().find((branch) => branch.id === sale.branchId)?.timezone;
    return formatDateTime(sale.createdAt, zone ?? 'America/Mexico_City');
  }
}
