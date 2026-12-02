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
import { InvoiceListQuery, InvoiceStatus, InvoiceSummary } from '../../core/models/money';
import { MoneyApi } from '../../core/services/money-api';
import { Paged } from '../../core/services/paged';
import { pesos } from '../../core/utils/mexico';
import { formatDay } from '../../core/utils/money';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';

type Filter = 'all' | InvoiceStatus;
const FILTERS: Filter[] = ['all', 'stamped', 'cancelled'];

/** Facturas emitidas, con filtros por estado, fechas y búsqueda. */
@Component({
  selector: 'app-invoices-list',
  imports: [FormsModule, RouterLink, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invoices-list.html',
})
export class InvoicesListPage {
  private readonly api = inject(MoneyApi);

  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly pesos = pesos;
  protected readonly filters = FILTERS;
  protected readonly list = new Paged<InvoiceSummary>();

  protected readonly status = signal<Filter>('all');
  protected readonly search = signal('');
  protected readonly debouncedSearch = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly filtered = computed(
    () => this.status() !== 'all' || !!this.debouncedSearch() || !!this.from() || !!this.to(),
  );

  private readonly query = computed<InvoiceListQuery>(() => ({
    status: this.status() === 'all' ? undefined : (this.status() as InvoiceStatus),
    q: this.debouncedSearch(),
    from: this.from(),
    to: this.to(),
  }));

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const query = this.query();
      void this.list.load((page) => this.api.invoices({ ...query, page, limit: 20 }));
    });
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
  }

  protected day(iso: string): string {
    return formatDay(iso, 'America/Mexico_City');
  }
}
