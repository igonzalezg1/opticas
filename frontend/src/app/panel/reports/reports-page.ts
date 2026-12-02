import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { t, tCount } from '../../core/i18n/i18n';
import {
  CommissionsReport,
  InventoryReport,
  LabReport,
  LAB_ORDER_STATUSES,
  ProductsReport,
  ReceivablesReport,
  ReservationsReport,
  SalesGroupBy,
  SalesReport,
} from '../../core/models/money';
import { Branch } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { MoneyApi } from '../../core/services/money-api';
import { pesos } from '../../core/utils/mexico';
import {
  DayRange,
  barRatio,
  can,
  formatLocalDate,
  isValidRange,
  rangeFor,
  todayIn,
} from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { StackedBars } from '../../shared/components/charts/stacked-bars';
import { MoneyRange } from '../../shared/components/money-range/money-range';

type Section =
  'sales' | 'products' | 'commissions' | 'receivables' | 'lab' | 'reservations' | 'inventory';

const OWNER_SECTIONS: Section[] = [
  'sales',
  'products',
  'commissions',
  'receivables',
  'lab',
  'reservations',
  'inventory',
];

const GROUPS: SalesGroupBy[] = ['day', 'branch', 'seller', 'method'];

/** Reportes del dueño; el vendedor solo ve sus comisiones. */
@Component({
  selector: 'app-reports-page',
  imports: [FormsModule, RouterLink, ErrorNote, MoneyRange, StackedBars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reports-page.html',
})
export class ReportsPage {
  private readonly api = inject(MoneyApi);
  private readonly coreApi = inject(Api);
  private readonly auth = inject(Auth);

  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly pesos = pesos;
  protected readonly formatLocalDate = formatLocalDate;
  protected readonly barRatio = barRatio;
  protected readonly groups = GROUPS;
  protected readonly labStatuses = LAB_ORDER_STATUSES;

  protected readonly isOwner = computed(() => can(this.auth.user()?.role, 'reports'));
  protected readonly sections = computed<Section[]>(() =>
    this.isOwner() ? OWNER_SECTIONS : ['commissions'],
  );
  protected readonly section = signal<Section>(
    can(this.auth.user()?.role, 'reports') ? 'sales' : 'commissions',
  );

  protected readonly branches = signal<Branch[]>([]);
  protected readonly branchId = signal<number | null>(null);
  protected readonly showBranch = computed(
    () => this.isOwner() && this.auth.user()?.branchId == null && this.branches().length > 1,
  );
  protected readonly today = computed(() => {
    const zone =
      this.branches().find(
        (branch) => branch.id === (this.branchId() ?? this.auth.user()?.branchId),
      )?.timezone ?? this.branches()[0]?.timezone;
    return todayIn(zone ?? 'America/Mexico_City');
  });

  protected readonly range = signal<DayRange>(rangeFor('month', todayIn('America/Mexico_City')));
  protected readonly rangeValid = computed(() => isValidRange(this.range()));
  protected readonly groupBy = signal<SalesGroupBy>('day');

  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected readonly sales = signal<SalesReport | null>(null);
  protected readonly products = signal<ProductsReport | null>(null);
  protected readonly commissions = signal<CommissionsReport | null>(null);
  protected readonly receivables = signal<ReceivablesReport | null>(null);
  protected readonly lab = signal<LabReport | null>(null);
  protected readonly reservations = signal<ReservationsReport | null>(null);
  protected readonly inventory = signal<InventoryReport | null>(null);

  protected readonly salesColumns = computed(() =>
    (this.sales()?.breakdown ?? []).map((row) => ({
      label: this.groupBy() === 'day' ? row.key.slice(8) : row.label,
      values: { value: this.groupBy() === 'method' ? row.collected : row.sold },
    })),
  );
  protected readonly stackParts = [{ key: 'value', color: 'var(--color-brand)' }];
  protected readonly salesMax = computed(() =>
    Math.max(
      0,
      ...(this.sales()?.breakdown ?? []).map((row) =>
        this.groupBy() === 'method' ? row.collected : row.sold,
      ),
    ),
  );
  protected readonly productsMax = computed(() =>
    Math.max(0, ...(this.products()?.items ?? []).map((item) => item.units)),
  );

  constructor() {
    void this.loadBranches();
    effect(() => {
      const section = this.section();
      const range = this.range();
      const branchId = this.branchId();
      const groupBy = this.groupBy();
      if (section !== 'inventory' && !isValidRange(range)) return;
      untracked(() => void this.load(section, range, branchId, groupBy));
    });
  }

  private async loadBranches(): Promise<void> {
    try {
      const branches = (await this.coreApi.branches()).filter((branch) => branch.active);
      this.branches.set(branches);
      if (this.range().to !== this.today()) this.range.set(rangeFor('month', this.today()));
    } catch {
      this.branches.set([]);
    }
  }

  private async load(
    section: Section,
    range: DayRange,
    branchId: number | null,
    groupBy: SalesGroupBy,
  ): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    const query = { ...range, ...(branchId ? { branchId } : {}) };
    try {
      switch (section) {
        case 'sales':
          this.sales.set(await this.api.salesReport(query, groupBy));
          break;
        case 'products':
          this.products.set(await this.api.productsReport(query, 15));
          break;
        case 'commissions':
          this.commissions.set(await this.api.commissionsReport(query));
          break;
        case 'receivables':
          this.receivables.set(await this.api.receivablesReport(query));
          break;
        case 'lab':
          this.lab.set(await this.api.labReport(query));
          break;
        case 'reservations':
          this.reservations.set(await this.api.reservationsReport(query));
          break;
        case 'inventory':
          this.inventory.set(await this.api.inventoryReport(branchId ?? undefined));
          break;
      }
    } catch (reason) {
      this.error.set(moneyErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected labCount(status: string): number {
    return this.lab()?.byStatus[status] ?? 0;
  }

  protected percent(value: number, total: number): number {
    return total > 0 ? Math.round((value / total) * 100) : 0;
  }
}
