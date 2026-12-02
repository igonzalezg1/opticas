import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../core/i18n/i18n';
import { Branch } from '../../core/models/models';
import { StockResult, StockView } from '../../core/models/catalog';
import { CatalogApi } from '../../core/services/catalog-api';
import { isWholeNumber } from '../../core/utils/catalog';
import { apiErrorMessage } from '../../core/utils/format';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Modal } from '../../shared/components/modal/modal';

export type StockMode = 'in' | 'out' | 'count' | 'transfer';

export interface StockChange {
  mode: StockMode;
  results: StockResult[];
}

/** Entrada, salida, conteo o traspaso de un producto en una sucursal. */
@Component({
  selector: 'app-stock-dialog',
  imports: [FormsModule, ErrorNote, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal
      size="sm"
      [open]="mode() !== null"
      [title]="mode() ? t('inventory.dialog.titles.' + mode()) : ''"
      [subtitle]="productName()"
      (closed)="closed.emit()"
    >
      <form id="stock-form" class="grid gap-4" (ngSubmit)="save()" novalidate>
        @if (mode() === 'transfer') {
          <div>
            <label class="field-label" for="stock-from">{{ t('inventory.dialog.from') }}</label>
            <select id="stock-from" class="field" name="from" [(ngModel)]="fromBranchId">
              @for (branch of branches(); track branch.id) {
                <option [ngValue]="branch.id">{{ branch.name }}</option>
              }
            </select>
          </div>
          <div>
            <label class="field-label" for="stock-to">{{ t('inventory.dialog.to') }}</label>
            <select id="stock-to" class="field" name="to" [(ngModel)]="toBranchId">
              @for (branch of branches(); track branch.id) {
                <option [ngValue]="branch.id">{{ branch.name }}</option>
              }
            </select>
          </div>
        } @else if (branches().length > 1) {
          <div>
            <label class="field-label" for="stock-branch">{{ t('inventory.dialog.branch') }}</label>
            <select
              id="stock-branch"
              class="field"
              name="branch"
              [(ngModel)]="branchId"
              [disabled]="lockedBranch()"
            >
              @for (branch of branches(); track branch.id) {
                <option [ngValue]="branch.id">{{ branch.name }}</option>
              }
            </select>
          </div>
        }

        @if (current(); as stock) {
          @if (mode() !== 'transfer') {
            <p class="text-small text-muted">
              {{
                t('inventory.dialog.currentStock', {
                  quantity: stock.quantity,
                  available: stock.available,
                })
              }}
            </p>
          }
        }

        <div>
          <label class="field-label" for="stock-quantity">
            {{
              t(mode() === 'count' ? 'inventory.dialog.quantityCount' : 'inventory.dialog.quantity')
            }}
          </label>
          <input
            id="stock-quantity"
            class="field"
            name="quantity"
            inputmode="numeric"
            maxlength="6"
            [(ngModel)]="quantity"
            [attr.aria-invalid]="submitted() && !quantityOk()"
          />
          @if (submitted() && !quantityOk()) {
            <p class="field-error">{{ t('inventory.dialog.quantityError') }}</p>
          } @else if (mode() === 'count') {
            <p class="field-hint">{{ t('inventory.dialog.countHint') }}</p>
          }
        </div>

        @if (mode() === 'count') {
          <div>
            <label class="field-label" for="stock-min">{{ t('inventory.dialog.minimum') }}</label>
            <input
              id="stock-min"
              class="field"
              name="minimum"
              inputmode="numeric"
              maxlength="6"
              [(ngModel)]="minimum"
            />
            <p class="field-hint">{{ t('inventory.dialog.minimumHint') }}</p>
          </div>
        }

        <div>
          <label class="field-label" for="stock-note">
            {{ t(mode() === 'out' ? 'inventory.dialog.noteRequired' : 'inventory.dialog.note') }}
            @if (mode() !== 'out') {
              <span class="font-normal text-muted">({{ t('common.optional') }})</span>
            }
          </label>
          <input
            id="stock-note"
            class="field"
            name="note"
            maxlength="200"
            [placeholder]="mode() === 'out' ? t('inventory.dialog.notePlaceholder') : ''"
            [(ngModel)]="note"
            [attr.aria-invalid]="submitted() && !noteOk()"
          />
          @if (submitted() && !noteOk()) {
            <p class="field-error">{{ t('inventory.dialog.noteError') }}</p>
          }
        </div>

        <app-error-note [message]="error()" />
      </form>
      <div modal-footer class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn btn-secondary" (click)="closed.emit()">
          {{ t('common.cancel') }}
        </button>
        <button type="submit" form="stock-form" class="btn btn-dark" [disabled]="saving()">
          @if (saving()) {
            <span class="spinner"></span>
          }
          {{ t('inventory.dialog.save') }}
        </button>
      </div>
    </app-modal>
  `,
})
export class StockDialog {
  private readonly api = inject(CatalogApi);
  protected readonly t = t;

  readonly mode = input<StockMode | null>(null);
  readonly productId = input.required<number>();
  readonly productName = input('');
  readonly branches = input.required<Branch[]>();
  readonly branchId_ = input<number | null>(null, { alias: 'branchId' });
  readonly lockedBranch = input(false);
  readonly stocks = input<StockView[]>([]);
  readonly saved = output<StockChange>();
  readonly closed = output<void>();

  protected branchId = 0;
  protected fromBranchId = 0;
  protected toBranchId = 0;
  protected quantity = '';
  protected minimum = '';
  protected note = '';
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly current = computed(() => {
    const branchId = this.branchId_();
    return this.stocks().find((stock) => stock.branchId === branchId) ?? null;
  });

  constructor() {
    effect(() => {
      const mode = this.mode();
      if (mode === null) return;
      untracked(() => {
        const branches = this.branches();
        const initial = this.branchId_() ?? branches[0]?.id ?? 0;
        this.branchId = initial;
        this.fromBranchId = initial;
        this.toBranchId = branches.find((branch) => branch.id !== initial)?.id ?? initial;
        const stock = this.stocks().find((item) => item.branchId === initial);
        this.quantity = mode === 'count' && stock ? String(stock.quantity) : '';
        this.minimum = stock ? String(stock.minQuantity) : '';
        this.note = '';
        this.submitted.set(false);
        this.error.set('');
      });
    });
  }

  protected quantityOk(): boolean {
    const raw = this.quantity.trim();
    if (!isWholeNumber(raw)) return false;
    return this.mode() === 'count' ? true : Number(raw) >= 1;
  }

  protected noteOk(): boolean {
    return this.mode() !== 'out' || this.note.trim().length >= 3;
  }

  protected async save(): Promise<void> {
    const mode = this.mode();
    this.submitted.set(true);
    if (!mode || this.saving() || !this.quantityOk() || !this.noteOk()) return;
    if (mode === 'transfer' && this.fromBranchId === this.toBranchId) {
      this.error.set(t('inventory.dialog.sameBranch'));
      return;
    }
    this.saving.set(true);
    this.error.set('');
    const productId = this.productId();
    const quantity = Number(this.quantity);
    const note = this.note.trim();
    try {
      let results: StockResult[];
      if (mode === 'in') {
        results = [
          await this.api.enterStock({
            productId,
            branchId: this.branchId,
            quantity,
            note: note || undefined,
          }),
        ];
      } else if (mode === 'out') {
        results = [
          await this.api.exitStock({ productId, branchId: this.branchId, quantity, note }),
        ];
      } else if (mode === 'count') {
        const minimum = isWholeNumber(this.minimum) ? Number(this.minimum) : undefined;
        results = [
          await this.api.countStock({
            productId,
            branchId: this.branchId,
            quantity,
            minQuantity: minimum,
            note: note || undefined,
          }),
        ];
      } else {
        const transfer = await this.api.transferStock({
          productId,
          fromBranchId: this.fromBranchId,
          toBranchId: this.toBranchId,
          quantity,
          note: note || undefined,
        });
        results = [transfer.from, transfer.to];
      }
      this.saved.emit({ mode, results });
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }
}
