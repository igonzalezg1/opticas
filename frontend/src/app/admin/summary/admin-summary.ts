import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t, tCount } from '../../core/i18n/i18n';
import { AdminSummary } from '../../core/models/admin';
import { AdminApi } from '../../core/services/admin-api';
import { percent } from '../../core/utils/admin';
import { apiErrorMessage } from '../../core/utils/format';
import { pesos } from '../../core/utils/mexico';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';

@Component({
  selector: 'app-admin-summary',
  imports: [RouterLink, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-summary.html',
})
export class AdminSummaryPage {
  private readonly api = inject(AdminApi);
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly pesos = pesos;

  protected readonly summary = signal<AdminSummary | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly bars = computed(() => {
    const opticas = this.summary()?.opticas;
    if (!opticas) return [];
    return [
      {
        key: 'active',
        count: opticas.active,
        total: opticas.total,
        width: percent(opticas.active, opticas.total),
      },
      {
        key: 'published',
        count: opticas.published,
        total: opticas.total,
        width: percent(opticas.published, opticas.total),
      },
    ];
  });

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.summary.set(await this.api.summary());
    } catch (reason) {
      this.error.set(apiErrorMessage(reason) || t('admin.summary.error'));
    } finally {
      this.loading.set(false);
    }
  }
}
