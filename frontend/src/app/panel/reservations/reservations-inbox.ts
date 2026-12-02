import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { t, tCount } from '../../core/i18n/i18n';
import { Branch } from '../../core/models/models';
import { ReservationStatus, ReservationSummary, StaffReservation } from '../../core/models/portal';
import { Api } from '../../core/services/api';
import { mediaUrl } from '../../core/services/api-client';
import { Auth } from '../../core/services/auth';
import { Paged } from '../../core/services/paged';
import { PortalApi } from '../../core/services/portal-api';
import { Toasts } from '../../core/services/toast';
import { apiErrorCode, apiErrorMessage } from '../../core/utils/format';
import { formatPhone, pesos } from '../../core/utils/mexico';
import { isActiveReservation, timeLeft } from '../../core/utils/portal';
import { INBOX_POLL_MS, previewMessage, sortByAttention } from '../../core/utils/reservation-chat';
import { sessionWhen } from '../../core/utils/dates';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Segmented, SegmentedOption } from '../../shared/components/segmented/segmented';

type Tab = 'pending' | 'confirmed' | 'all';
const CLOSED: ReservationStatus[] = ['expired', 'cancelled', 'rejected', 'fulfilled'];

@Component({
  selector: 'app-reservations-inbox',
  imports: [FormsModule, RouterLink, ErrorNote, Icon, Segmented],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reservations-inbox.html',
})
export class ReservationsInboxPage {
  private readonly portal = inject(PortalApi);
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly pesos = pesos;
  protected readonly formatPhone = formatPhone;
  protected readonly closed = CLOSED;

  protected readonly canWrite = computed(() =>
    ['owner', 'seller'].includes(this.auth.user()?.role ?? ''),
  );
  protected readonly status = signal<ReservationStatus | ''>('pending');
  protected readonly search = signal('');
  protected readonly branchId = signal<number | null>(null);
  protected readonly branches = signal<Branch[]>([]);
  protected readonly summary = signal<ReservationSummary | null>(null);
  protected readonly newLeads = signal(0);
  protected readonly now = signal(Date.now());
  protected readonly confirmingId = signal<number | null>(null);
  protected readonly list = new Paged<StaffReservation>();
  private settled = false;
  protected readonly lockedBranch = computed(() => this.auth.user()?.branchId != null);

  protected readonly tabs = computed<SegmentedOption<Tab>[]>(() => {
    const counts = this.summary()?.counts;
    return [
      {
        value: 'pending',
        label: `${t('reservations.tabs.pending')}${counts ? ` (${counts.pending})` : ''}`,
      },
      {
        value: 'confirmed',
        label: `${t('reservations.tabs.confirmed')}${counts ? ` (${counts.confirmed})` : ''}`,
      },
      { value: 'all', label: t('reservations.tabs.all') },
    ];
  });
  protected readonly tab = computed<Tab | null>(() => {
    const status = this.status();
    if (status === 'pending' || status === 'confirmed') return status;
    return status === '' ? 'all' : null;
  });
  protected readonly closedStatus = computed(() =>
    CLOSED.includes(this.status() as ReservationStatus) ? this.status() : '',
  );

  protected readonly items = computed(() => sortByAttention(this.list.items()));
  protected readonly timezones = computed(
    () => new Map(this.branches().map((branch) => [branch.id, branch.timezone])),
  );

  constructor() {
    void this.init();
    const tick = setInterval(() => this.now.set(Date.now()), 30_000);
    const refresh = setInterval(() => this.refreshVisible(), INBOX_POLL_MS);
    const onVisible = () => this.refreshVisible();
    document.addEventListener('visibilitychange', onVisible);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(tick);
      clearInterval(refresh);
      document.removeEventListener('visibilitychange', onVisible);
    });
    effect(() => {
      const query = {
        status: this.status() || undefined,
        q: this.search() || undefined,
        branchId: this.branchId() ?? undefined,
        limit: 20,
      };
      this.list.load((page) => this.portal.reservations({ ...query, page }));
    });
  }

  private async init(): Promise<void> {
    const mine = this.auth.user()?.branchId;
    if (mine != null) this.branchId.set(mine);
    await Promise.all([
      this.api
        .branches()
        .then((branches) => this.branches.set(branches))
        .catch(() => undefined),
      this.refreshSummary(),
      this.portal
        .leads({ status: 'new', limit: 1 })
        .then((page) => this.newLeads.set(page.total))
        .catch(() => undefined),
    ]);
  }

  private refreshVisible(): void {
    if (document.hidden) return;
    void this.refreshSummary();
    if (!this.list.loading() && !this.list.loadingMore() && this.list.items().length <= 20) {
      void this.list.refresh();
    }
  }

  private async refreshSummary(): Promise<void> {
    try {
      const summary = await this.portal.reservationSummary();
      this.summary.set(summary);
      if (!this.settled) {
        this.settled = true;
        if (
          summary.counts.pending === 0 &&
          summary.counts.confirmed > 0 &&
          this.status() === 'pending'
        ) {
          this.status.set('confirmed');
        }
      }
    } catch {
      this.summary.set(null);
    }
  }

  protected setTab(tab: Tab | null): void {
    if (tab === null) return;
    this.settled = true;
    this.status.set(tab === 'all' ? '' : tab);
  }

  protected showConfirmed(): void {
    this.setTab('confirmed');
  }

  protected setClosed(value: string): void {
    this.settled = true;
    this.status.set(value ? (value as ReservationStatus) : 'pending');
  }

  protected selectValue(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value.trim());
  }

  protected lastMessage(item: StaffReservation): string {
    return item.lastMessage ? previewMessage(item.lastMessage.body, 100) : '';
  }

  protected pickup(item: StaffReservation): string {
    if (!item.appointment) return '';
    const zone = this.timezones().get(item.branch.id) ?? 'America/Mexico_City';
    return t('reservations.pickup', { when: sessionWhen(item.appointment.startsAt, zone) });
  }

  protected image(item: StaffReservation): string | null {
    return mediaUrl(item.product.images[0]?.url);
  }

  protected left(item: StaffReservation): string {
    if (!isActiveReservation(item.status)) return '';
    const left = timeLeft(item.expiresAt, this.now());
    if (left.expired) return t('reservations.left.expired');
    if (left.days > 0) return t('reservations.left.days', { days: left.days, hours: left.hours });
    if (left.hours > 0)
      return t('reservations.left.hours', { hours: left.hours, minutes: left.minutes });
    return t('reservations.left.minutes', { minutes: left.minutes });
  }

  protected urgent(item: StaffReservation): boolean {
    return (
      isActiveReservation(item.status) &&
      timeLeft(item.expiresAt, this.now()).totalMinutes < 12 * 60
    );
  }

  protected async confirm(item: StaffReservation): Promise<void> {
    if (this.confirmingId() !== null) return;
    this.confirmingId.set(item.id);
    try {
      const updated = await this.portal.confirmReservation(item.id);
      this.list.items.update((items) => items.map((row) => (row.id === item.id ? updated : row)));
      this.toasts.success(t('reservations.confirmed'));
      void this.refreshSummary();
      if (this.status() === 'pending') void this.list.refresh();
    } catch (reason) {
      this.toasts.error(
        apiErrorCode(reason) === 'RESERVATION_CLOSED'
          ? t('reservations.closedError')
          : apiErrorMessage(reason),
      );
      void this.list.refresh();
      void this.refreshSummary();
    } finally {
      this.confirmingId.set(null);
    }
  }
}
