import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { t } from '../../core/i18n/i18n';
import { AdminOpticaDetail } from '../../core/models/admin';
import { AdminApi } from '../../core/services/admin-api';
import { Toasts } from '../../core/services/toast';
import { adminDate, subscriptionTone } from '../../core/utils/admin';
import { apiErrorMessage, apiErrorStatus } from '../../core/utils/format';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';

@Component({
  selector: 'app-admin-optica-detail',
  imports: [RouterLink, ErrorNote, Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-optica-detail.html',
})
export class AdminOpticaDetailPage {
  private readonly api = inject(AdminApi);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly adminDate = adminDate;
  protected readonly subscriptionTone = subscriptionTone;

  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => Number(params.get('id')))),
    { initialValue: 0 },
  );

  protected readonly optica = signal<AdminOpticaDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly confirmingDeactivate = signal(false);

  constructor() {
    effect(() => void this.load(this.id()));
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set('');
    try {
      this.optica.set(await this.api.optica(id));
    } catch (reason) {
      this.optica.set(null);
      if (apiErrorStatus(reason) === 404) this.notFound.set(true);
      else this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected async setPublished(published: boolean): Promise<void> {
    await this.change({ published });
  }

  protected async setActive(active: boolean): Promise<void> {
    if (active) await this.change({ active });
    else this.confirmingDeactivate.set(true);
  }

  protected async confirmDeactivate(): Promise<void> {
    await this.change({ active: false });
    this.confirmingDeactivate.set(false);
  }

  private async change(changes: { active?: boolean; published?: boolean }): Promise<void> {
    const current = this.optica();
    if (!current || this.busy()) return;
    this.busy.set(true);
    try {
      await this.api.updateOptica(current.id, changes);
      this.optica.set({ ...current, ...changes });
      this.toasts.success(t('admin.opticas.updated'));
    } catch (reason) {
      this.toasts.error(apiErrorMessage(reason));
    } finally {
      this.busy.set(false);
    }
  }

  protected place(branch: { city: string | null; state: string | null }): string {
    return [branch.city, branch.state].filter(Boolean).join(', ') || t('admin.optica.noPlace');
  }
}
