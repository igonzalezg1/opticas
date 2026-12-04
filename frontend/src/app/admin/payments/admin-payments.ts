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
import { t, tCount } from '../../core/i18n/i18n';
import { AdminCharge } from '../../core/models/admin';
import { AdminApi } from '../../core/services/admin-api';
import { Paged } from '../../core/services/paged';
import { adminDateTime, debounce, endOfDay, startOfDay } from '../../core/utils/admin';
import { money } from '../../core/utils/billing';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';

@Component({
  selector: 'app-admin-payments',
  imports: [FormsModule, RouterLink, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-payments.html',
})
export class AdminPaymentsPage {
  private readonly api = inject(AdminApi);
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly money = money;
  protected readonly adminDateTime = adminDateTime;

  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  protected readonly opticaId = computed(() => Number(this.params()?.get('opticaId')) || undefined);
  protected readonly opticaName = computed(() => this.params()?.get('opticaName') ?? '');

  protected readonly list = new Paged<AdminCharge>();
  protected readonly amount = signal(0);
  protected readonly search = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');

  private readonly applySearch = debounce((value: string) => this.search.set(value.trim()), 300);

  constructor() {
    effect(() => {
      const q = this.search() || undefined;
      const from = this.from() ? startOfDay(this.from()) : undefined;
      const to = this.to() ? endOfDay(this.to()) : undefined;
      const opticaId = this.opticaId();
      void this.list.load(async (page) => {
        const result = await this.api.charges({ q, from, to, opticaId, page, limit: 25 });
        this.amount.set(result.amount);
        return result;
      });
    });
  }

  protected onSearch(event: Event): void {
    this.applySearch((event.target as HTMLInputElement).value);
  }

  protected clearDates(): void {
    this.from.set('');
    this.to.set('');
  }
}
