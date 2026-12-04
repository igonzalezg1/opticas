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
import { map } from 'rxjs';
import { t } from '../../core/i18n/i18n';
import { AdminOpticaDetail } from '../../core/models/admin';
import { PlanKey } from '../../core/models/models';
import { AdminApi } from '../../core/services/admin-api';
import { Toasts } from '../../core/services/toast';
import {
  accountStatus,
  adminDate,
  dateInput,
  endOfDay,
  PLAN_KEYS,
  subscriptionLine,
  subscriptionTone,
} from '../../core/utils/admin';
import { money } from '../../core/utils/billing';
import { apiErrorMessage, apiErrorStatus } from '../../core/utils/format';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';

@Component({
  selector: 'app-admin-optica-detail',
  imports: [FormsModule, RouterLink, ErrorNote, Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-optica-detail.html',
})
export class AdminOpticaDetailPage {
  private readonly api = inject(AdminApi);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly adminDate = adminDate;
  protected readonly subscriptionTone = subscriptionTone;
  protected readonly subscriptionLine = subscriptionLine;
  protected readonly accountStatus = accountStatus;
  protected readonly money = money;
  protected readonly planKeys = PLAN_KEYS;
  protected readonly today = dateInput(new Date());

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
  protected readonly dialog = signal<'grant' | 'cancel' | null>(null);
  protected readonly dialogError = signal('');
  protected readonly grantUntil = signal('');
  protected readonly grantPlan = signal<PlanKey>('basico');
  protected readonly grantSteps = [
    { key: 'week', days: 7 },
    { key: 'month', days: 30 },
    { key: 'quarter', days: 90 },
    { key: 'year', days: 365 },
  ];

  /** Con suscripción en Conekta no hay cortesías: primero se cancela. */
  protected readonly charging = computed(() => {
    const subscription = this.optica()?.subscription;
    if (!subscription?.inConekta) return false;
    return (
      subscription.state === 'active' ||
      subscription.state === 'past_due' ||
      (subscription.state === 'trialing' && !!subscription.cardLast4)
    );
  });
  protected readonly canGrant = computed(() => {
    const state = this.optica()?.subscription.state;
    return state !== 'active' && state !== 'past_due';
  });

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

  private grantBase(): Date {
    const until = this.optica()?.subscription.accessUntil;
    return until && new Date(until) > new Date() ? new Date(until) : new Date();
  }

  protected openGrant(): void {
    const current = this.optica();
    if (!current) return;
    this.dialogError.set('');
    this.grantPlan.set(current.subscription.plan);
    this.addDays(30);
    this.dialog.set('grant');
  }

  protected addDays(days: number): void {
    this.grantUntil.set(dateInput(new Date(this.grantBase().getTime() + days * 86_400_000)));
  }

  protected openCancel(): void {
    this.dialogError.set('');
    this.dialog.set('cancel');
  }

  protected grant(): void {
    if (!this.grantUntil()) return;
    void this.run(
      (id) =>
        this.api.grant(id, { trialEndsAt: endOfDay(this.grantUntil()), plan: this.grantPlan() }),
      t('admin.optica.granted'),
    );
  }

  protected cancelSubscription(): void {
    void this.run((id) => this.api.cancelSubscription(id), t('admin.optica.canceled'));
  }

  protected refresh(): void {
    void this.run((id) => this.api.refreshSubscription(id), t('admin.optica.refreshed'));
  }

  private async run(
    action: (id: number) => Promise<AdminOpticaDetail>,
    done: string,
  ): Promise<void> {
    const current = this.optica();
    if (!current || this.busy()) return;
    this.busy.set(true);
    this.dialogError.set('');
    try {
      this.optica.set(await action(current.id));
      this.dialog.set(null);
      this.toasts.success(done);
    } catch (reason) {
      if (this.dialog()) this.dialogError.set(apiErrorMessage(reason));
      else this.toasts.error(apiErrorMessage(reason));
    } finally {
      this.busy.set(false);
    }
  }

  protected place(branch: { city: string | null; state: string | null }): string {
    return [branch.city, branch.state].filter(Boolean).join(', ') || t('admin.optica.noPlace');
  }
}
