import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { t, tCount } from '../../core/i18n/i18n';
import { AdminCustomer } from '../../core/models/admin';
import { AdminApi } from '../../core/services/admin-api';
import { Paged } from '../../core/services/paged';
import { Toasts } from '../../core/services/toast';
import { adminDate, debounce } from '../../core/utils/admin';
import { apiErrorMessage } from '../../core/utils/format';
import { formatPhone } from '../../core/utils/mexico';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';

@Component({
  selector: 'app-admin-customers',
  imports: [NgTemplateOutlet, ErrorNote, Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-customers.html',
})
export class AdminCustomersPage {
  private readonly api = inject(AdminApi);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly adminDate = adminDate;
  protected readonly formatPhone = formatPhone;

  protected readonly list = new Paged<AdminCustomer>();
  protected readonly search = signal('');
  protected readonly busyId = signal<number | null>(null);
  protected readonly deactivating = signal<AdminCustomer | null>(null);

  private readonly applySearch = debounce((value: string) => this.search.set(value.trim()), 300);

  constructor() {
    effect(() => {
      const q = this.search() || undefined;
      void this.list.load((page) => this.api.customers({ q, page, limit: 20 }));
    });
  }

  protected onSearch(event: Event): void {
    this.applySearch((event.target as HTMLInputElement).value);
  }

  protected async setActive(item: AdminCustomer, active: boolean): Promise<void> {
    if (!active) {
      this.deactivating.set(item);
      return;
    }
    await this.change(item, true);
  }

  protected async confirmDeactivate(): Promise<void> {
    const item = this.deactivating();
    if (!item) return;
    await this.change(item, false);
    this.deactivating.set(null);
  }

  private async change(item: AdminCustomer, active: boolean): Promise<void> {
    if (this.busyId() !== null) return;
    this.busyId.set(item.id);
    try {
      await this.api.updateCustomer(item.id, active);
      this.list.items.update((items) =>
        items.map((row) => (row.id === item.id ? { ...row, active } : row)),
      );
      this.toasts.success(t('admin.customers.updated'));
    } catch (reason) {
      this.toasts.error(apiErrorMessage(reason));
    } finally {
      this.busyId.set(null);
    }
  }
}
