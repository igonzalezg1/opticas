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
import { Router, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { CashSessionDetail, CashSessionSummary } from '../../core/models/money';
import { Branch } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { liveRefresh } from '../../core/services/live-refresh';
import { MoneyApi } from '../../core/services/money-api';
import { Paged } from '../../core/services/paged';
import { Toasts } from '../../core/services/toast';
import { pesos } from '../../core/utils/mexico';
import { can, cashDifference, formatDateTime } from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { MoneyCashSummary } from '../../shared/components/money-cash-summary/money-cash-summary';

type CashModal = 'in' | 'out' | 'close';

/** La caja de la sucursal: apertura, entradas y salidas, corte y cortes anteriores. */
@Component({
  selector: 'app-cash-page',
  imports: [FormsModule, RouterLink, ErrorNote, Icon, Modal, MoneyCashSummary],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cash-page.html',
})
export class CashPage {
  private readonly api = inject(MoneyApi);
  private readonly coreApi = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);

  protected readonly t = t;
  protected readonly pesos = pesos;

  protected readonly canUse = computed(() => can(this.auth.user()?.role, 'cash'));
  protected readonly branches = signal<Branch[]>([]);
  protected readonly branchId = signal<number | null>(null);
  protected readonly showBranch = computed(
    () => this.auth.user()?.branchId == null && this.branches().length > 1,
  );
  protected readonly zone = computed(
    () =>
      this.branches().find((branch) => branch.id === this.branchId())?.timezone ??
      'America/Mexico_City',
  );

  protected readonly session = signal<CashSessionDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly actionError = signal('');
  protected readonly saving = signal(false);
  protected readonly modal = signal<CashModal | null>(null);
  protected readonly history = new Paged<CashSessionSummary>();

  protected readonly openingAmount = signal<number | null>(0);
  protected readonly movementAmount = signal<number | null>(null);
  protected movementReason = '';
  protected readonly countedAmount = signal<number | null>(null);
  protected closeNotes = '';

  protected readonly difference = computed(() => {
    const session = this.session();
    return session ? cashDifference(this.countedAmount(), session.totals.expectedCash) : null;
  });

  constructor() {
    void this.init();
    liveRefresh('panel', ['sale.updated'], () => {
      if (!this.loading()) void this.load();
    });
    effect(() => {
      const branchId = this.branchId();
      if (this.branches().length === 0 && this.auth.user()?.branchId == null) return;
      untracked(() => {
        void this.load();
        void this.history.load((page) =>
          this.api.cashSessions({ branchId: branchId ?? undefined, page, limit: 10 }),
        );
      });
    });
  }

  private async init(): Promise<void> {
    try {
      const branches = (await this.coreApi.branches()).filter((branch) => branch.active);
      this.branches.set(branches);
      this.branchId.set(this.auth.user()?.branchId ?? branches[0]?.id ?? null);
    } catch (reason) {
      this.error.set(moneyErrorMessage(reason));
      this.loading.set(false);
    }
  }

  protected async load(): Promise<void> {
    this.error.set('');
    try {
      this.session.set(await this.api.currentCash(this.branchId() ?? undefined));
    } catch (reason) {
      this.error.set(moneyErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected when(iso: string, zone = this.zone()): string {
    return formatDateTime(iso, zone);
  }

  protected zoneOf(branchId: number): string {
    return this.branches().find((branch) => branch.id === branchId)?.timezone ?? this.zone();
  }

  protected openModal(modal: CashModal): void {
    this.actionError.set('');
    this.movementAmount.set(null);
    this.movementReason = '';
    this.countedAmount.set(null);
    this.closeNotes = '';
    this.modal.set(modal);
  }

  protected closeModal(): void {
    this.modal.set(null);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.actionError.set('');
    try {
      await action();
    } catch (reason) {
      this.actionError.set(moneyErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }

  protected openCash(): Promise<void> {
    return this.run(async () => {
      this.session.set(
        await this.api.openCash({
          branchId: this.branchId() ?? undefined,
          openingAmount: Math.max(0, this.openingAmount() ?? 0),
        }),
      );
      this.toasts.success(t('cash.closed.toast'));
    });
  }

  protected addMovement(): Promise<void> {
    const type = this.modal();
    const amount = this.movementAmount();
    if ((type !== 'in' && type !== 'out') || !amount || amount <= 0) return Promise.resolve();
    return this.run(async () => {
      this.session.set(
        await this.api.addCashMovement({
          branchId: this.branchId() ?? undefined,
          type,
          amount,
          reason: this.movementReason.trim(),
        }),
      );
      this.toasts.success(t('cash.movement.toast'));
      this.closeModal();
    });
  }

  protected closeCash(): Promise<void> {
    const counted = this.countedAmount();
    if (counted === null || counted < 0) return Promise.resolve();
    return this.run(async () => {
      const closed = await this.api.closeCash({
        branchId: this.branchId() ?? undefined,
        countedAmount: counted,
        ...(this.closeNotes.trim() ? { notes: this.closeNotes.trim() } : {}),
      });
      this.toasts.success(t('cash.close.toast'));
      this.closeModal();
      await this.router.navigate(['/panel/cash/sessions', closed.id]);
    });
  }
}
