import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { t, tCount } from '../../core/i18n/i18n';
import { AdminOptica } from '../../core/models/admin';
import { SubscriptionStatus } from '../../core/models/models';
import { AdminApi } from '../../core/services/admin-api';
import { Paged } from '../../core/services/paged';
import { Toasts } from '../../core/services/toast';
import {
  adminDate,
  debounce,
  newOpticaErrors,
  NewOpticaDraft,
  NewOpticaField,
  subscriptionTone,
} from '../../core/utils/admin';
import { apiErrorMessage } from '../../core/utils/format';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';

@Component({
  selector: 'app-admin-opticas',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, ErrorNote, Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-opticas.html',
})
export class AdminOpticasPage {
  private readonly api = inject(AdminApi);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly adminDate = adminDate;
  protected readonly subscriptionTone = subscriptionTone;

  protected readonly list = new Paged<AdminOptica>();
  protected readonly search = signal('');
  protected readonly state = signal<SubscriptionStatus | 'inactive' | ''>('');
  protected readonly states: (SubscriptionStatus | 'inactive')[] = [
    'trialing',
    'active',
    'past_due',
    'canceled',
    'expired',
    'inactive',
  ];
  protected readonly busyId = signal<number | null>(null);
  protected readonly deactivating = signal<AdminOptica | null>(null);

  protected readonly creating = signal(false);
  protected readonly createBusy = signal(false);
  protected readonly createSubmitted = signal(false);
  protected readonly createError = signal('');
  protected readonly invalid = signal<NewOpticaField[]>([]);
  protected draft: NewOpticaDraft = { name: '', adminName: '', adminEmail: '' };

  constructor() {
    effect(() => {
      const q = this.search() || undefined;
      const state = this.state() || undefined;
      void this.list.load((page) => this.api.opticas({ q, state, page, limit: 20 }));
    });
  }

  private readonly applySearch = debounce((value: string) => this.search.set(value.trim()), 300);

  protected onState(event: Event): void {
    this.state.set(
      (event.target as HTMLSelectElement).value as SubscriptionStatus | 'inactive' | '',
    );
  }

  protected onSearch(event: Event): void {
    this.applySearch((event.target as HTMLInputElement).value);
  }

  protected async setPublished(item: AdminOptica, published: boolean): Promise<void> {
    await this.change(item, { published });
  }

  protected async setActive(item: AdminOptica, active: boolean): Promise<void> {
    if (!active) {
      this.deactivating.set(item);
      return;
    }
    await this.change(item, { active });
  }

  protected async confirmDeactivate(): Promise<void> {
    const item = this.deactivating();
    if (!item) return;
    await this.change(item, { active: false });
    this.deactivating.set(null);
  }

  private async change(
    item: AdminOptica,
    changes: { active?: boolean; published?: boolean },
  ): Promise<void> {
    if (this.busyId() !== null) return;
    this.busyId.set(item.id);
    try {
      await this.api.updateOptica(item.id, changes);
      this.list.items.update((items) =>
        items.map((row) => (row.id === item.id ? { ...row, ...changes } : row)),
      );
      this.toasts.success(t('admin.opticas.updated'));
    } catch (reason) {
      this.toasts.error(apiErrorMessage(reason));
    } finally {
      this.busyId.set(null);
    }
  }

  protected openCreate(): void {
    this.draft = { name: '', adminName: '', adminEmail: '' };
    this.createSubmitted.set(false);
    this.createError.set('');
    this.invalid.set([]);
    this.creating.set(true);
  }

  protected revalidate(): void {
    if (this.createSubmitted()) this.invalid.set(newOpticaErrors(this.draft));
  }

  protected async create(): Promise<void> {
    this.createSubmitted.set(true);
    const errors = newOpticaErrors(this.draft);
    this.invalid.set(errors);
    if (errors.length || this.createBusy()) return;
    this.createBusy.set(true);
    this.createError.set('');
    try {
      const result = await this.api.createOptica({
        name: this.draft.name.trim(),
        adminName: this.draft.adminName.trim(),
        adminEmail: this.draft.adminEmail.trim().toLowerCase(),
      });
      this.creating.set(false);
      const email = result.admin.email;
      this.toasts.success(
        `${t('admin.opticas.createDialog.created', { name: result.optica.name })} ${
          result.inviteSent
            ? t('admin.opticas.createDialog.inviteSent', { email })
            : t('admin.opticas.createDialog.inviteFailed', { email })
        }`,
      );
      void this.list.refresh();
    } catch (reason) {
      this.createError.set(apiErrorMessage(reason));
    } finally {
      this.createBusy.set(false);
    }
  }
}
