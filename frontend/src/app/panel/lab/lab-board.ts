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
  LAB_BOARD_STATUSES,
  LabBoard,
  LabOrderStatus,
  LabOrderSummary,
} from '../../core/models/money';
import { Branch } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { liveRefresh } from '../../core/services/live-refresh';
import { MoneyApi } from '../../core/services/money-api';
import { Toasts } from '../../core/services/toast';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { can, formatLocalDate, nextLabStatus } from '../../core/utils/money';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';

type Columns = Record<LabOrderStatus, LabOrderSummary[]>;

const emptyColumns = (): Columns => ({
  ordered: [],
  in_lab: [],
  beveling: [],
  ready: [],
  delivered: [],
  cancelled: [],
});

/** Tablero del laboratorio: columnas por estado en escritorio, pestañas en teléfono. */
@Component({
  selector: 'app-lab-board',
  imports: [FormsModule, RouterLink, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lab-board.html',
})
export class LabBoardPage {
  private readonly api = inject(MoneyApi);
  private readonly coreApi = inject(Api);
  private readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);

  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly statuses = LAB_BOARD_STATUSES;
  protected readonly nextStatus = nextLabStatus;
  protected readonly formatLocalDate = formatLocalDate;

  protected readonly canManage = computed(() => can(this.auth.user()?.role, 'manageLab'));
  protected readonly branches = signal<Branch[]>([]);
  protected readonly branchId = signal<number | null>(null);
  protected readonly showBranch = computed(
    () => this.auth.user()?.branchId == null && this.branches().length > 1,
  );

  protected readonly search = signal('');
  protected readonly debouncedSearch = signal('');
  protected readonly onlyLate = signal(false);
  protected readonly tab = signal<LabOrderStatus>('ordered');

  protected readonly board = signal<LabBoard | null>(null);
  protected readonly columns = signal<Columns>(emptyColumns());
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly busyId = signal<number | null>(null);

  protected readonly total = computed(() =>
    this.statuses.reduce((sum, status) => sum + (this.board()?.counts[status] ?? 0), 0),
  );
  protected readonly filtered = computed(() => !!this.debouncedSearch() || this.onlyLate());

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    void this.loadBranches();
    liveRefresh('panel', ['lab.updated'], () => void this.load());
    effect(() => {
      this.branchId();
      this.debouncedSearch();
      this.onlyLate();
      untracked(() => void this.load());
    });
  }

  private async loadBranches(): Promise<void> {
    try {
      this.branches.set((await this.coreApi.branches()).filter((branch) => branch.active));
    } catch {
      this.branches.set([]);
    }
  }

  protected async load(): Promise<void> {
    this.error.set('');
    const branchId = this.branchId() ?? undefined;
    const q = this.debouncedSearch();
    const late = this.onlyLate() || undefined;
    try {
      const [board, ...pages] = await Promise.all([
        this.api.labBoard(branchId),
        ...this.statuses.map((status) =>
          this.api.labOrders({
            status,
            branchId,
            q,
            late,
            limit: status === 'delivered' ? 20 : 100,
          }),
        ),
      ]);
      const columns = emptyColumns();
      this.statuses.forEach((status, index) => (columns[status] = pages[index].items));
      this.board.set(board);
      this.columns.set(columns);
    } catch (reason) {
      this.error.set(moneyErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.debouncedSearch.set(value.trim()), 300);
  }

  protected async advance(order: LabOrderSummary): Promise<void> {
    const next = nextLabStatus(order.status);
    if (!next || this.busyId() !== null) return;
    this.busyId.set(order.id);
    this.error.set('');
    try {
      await this.api.changeLabStatus(order.id, next);
      this.toasts.success(
        t('lab.board.advanced', { folio: order.folio, status: t(`lab.status.${next}`) }),
      );
      await this.load();
    } catch (reason) {
      this.error.set(moneyErrorMessage(reason));
    } finally {
      this.busyId.set(null);
    }
  }
}
