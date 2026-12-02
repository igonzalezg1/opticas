import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { CashSessionDetail } from '../../core/models/money';
import { Branch } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { MoneyApi } from '../../core/services/money-api';
import { formatDateTime } from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { MoneyCashSummary } from '../../shared/components/money-cash-summary/money-cash-summary';
import { MoneyPrint } from '../../shared/components/money-print/money-print';
import { ZelunkoSeal } from '../../shared/components/zelunko-seal/zelunko-seal';

/** Un corte de caja, listo para imprimir. */
@Component({
  selector: 'app-cash-session',
  imports: [RouterLink, ErrorNote, Icon, MoneyCashSummary, MoneyPrint, ZelunkoSeal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cash-session.html',
})
export class CashSessionPage {
  private readonly api = inject(MoneyApi);
  private readonly coreApi = inject(Api);
  private readonly route = inject(ActivatedRoute);

  protected readonly t = t;
  private readonly params = toSignal(this.route.paramMap);
  protected readonly session = signal<CashSessionDetail | null>(null);
  protected readonly branches = signal<Branch[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly zone = computed(
    () =>
      this.branches().find((branch) => branch.id === this.session()?.branch.id)?.timezone ??
      'America/Mexico_City',
  );

  constructor() {
    void this.coreApi
      .branches()
      .then((branches) => this.branches.set(branches))
      .catch(() => undefined);
    effect(() => {
      const id = Number(this.params()?.get('id'));
      if (id) untracked(() => void this.load(id));
    });
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.session.set(await this.api.cashSession(id));
    } catch (reason) {
      this.error.set(moneyErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected when(iso: string): string {
    return formatDateTime(iso, this.zone());
  }

  protected print(): void {
    window.print();
  }
}
