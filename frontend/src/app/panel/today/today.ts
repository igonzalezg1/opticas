import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { t, tCount } from '../../core/i18n/i18n';
import { Dashboard } from '../../core/models/clinic';
import { Branch } from '../../core/models/models';
import { Auth } from '../../core/services/auth';
import { liveRefresh } from '../../core/services/live-refresh';
import { ClinicApi } from '../../core/services/clinic-api';
import { appointmentName, statusBadge } from '../../core/utils/clinic';
import { clockTime, dayOverline, greeting, startsIn } from '../../core/utils/dates';
import { apiErrorMessage, firstName } from '../../core/utils/format';
import { pesos } from '../../core/utils/mexico';
import { sectionsFor } from '../../core/utils/sections';
import { ClinicBranchPicker } from '../../shared/components/clinic-branch-picker/clinic-branch-picker';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';

type Tone = 'danger' | 'warning' | 'neutral';

interface Attention {
  key: string;
  tone: Tone;
  count: number | null;
  title: string;
  hint: string;
  link: string;
  action: string;
}

const TONE_BAR: Record<Tone, string> = {
  danger: 'border-l-danger',
  warning: 'border-l-warning',
  neutral: 'border-l-line-strong',
};

/** Inicio del día: lo que pide acción primero, luego citas y ventas de la sucursal. */
@Component({
  selector: 'app-today',
  imports: [RouterLink, ErrorNote, Icon, ClinicBranchPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './today.html',
})
export class TodayPage {
  private readonly api = inject(ClinicApi);
  private readonly auth = inject(Auth);
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly pesos = pesos;
  protected readonly clockTime = clockTime;
  protected readonly statusBadge = statusBadge;
  protected readonly appointmentName = appointmentName;
  protected readonly toneBar = TONE_BAR;

  protected readonly branchId = signal<number | null>(null);
  protected readonly branches = signal<Branch[]>([]);
  protected readonly data = signal<Dashboard | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly now = signal(Date.now());

  private readonly allowed = computed(
    () => new Set(sectionsFor(this.auth.user()?.role).map((section) => section.path)),
  );
  protected readonly canSell = computed(() => this.allowed().has('/panel/sales'));
  protected readonly allowedCash = computed(() => this.allowed().has('/panel/cash'));

  protected readonly name = computed(() => {
    const user = this.auth.user();
    return user ? firstName(user) : '';
  });
  protected readonly timezone = computed(
    () => this.data()?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  protected readonly overline = computed(() => dayOverline(new Date(this.now()), this.timezone()));
  protected readonly salute = computed(() => greeting(new Date(this.now()), this.timezone()));

  protected readonly attention = computed<Attention[]>(() => {
    const data = this.data();
    if (!data) return [];
    const open = this.allowed();
    const items: Attention[] = [];
    const add = (item: Attention) => {
      if (open.has(item.link)) items.push(item);
    };
    if (data.lab.overdue) {
      add({
        key: 'lab-overdue',
        tone: 'danger',
        count: data.lab.overdue,
        title: tCount('today.attention.labOverdue', data.lab.overdue),
        hint: t('today.attention.labOverdueHint'),
        link: '/panel/lab',
        action: t('today.attention.open'),
      });
    }
    if (data.followUps.overdue) {
      add({
        key: 'follow-overdue',
        tone: 'danger',
        count: data.followUps.overdue,
        title: tCount('today.attention.followUpsOverdue', data.followUps.overdue),
        hint: t('today.attention.followUpsOverdueHint'),
        link: '/panel/follow-ups',
        action: t('today.attention.open'),
      });
    }
    if (data.reservationsToConfirm) {
      add({
        key: 'reservations',
        tone: 'warning',
        count: data.reservationsToConfirm,
        title: tCount('today.attention.reservations', data.reservationsToConfirm),
        hint: t('today.attention.reservationsHint'),
        link: '/panel/reservations',
        action: t('today.attention.open'),
      });
    }
    if (data.lab.ready) {
      add({
        key: 'lab-ready',
        tone: 'warning',
        count: data.lab.ready,
        title: tCount('today.attention.labReady', data.lab.ready),
        hint: t('today.attention.labReadyHint'),
        link: '/panel/lab',
        action: t('today.attention.open'),
      });
    }
    if (data.followUps.today) {
      add({
        key: 'follow-today',
        tone: 'neutral',
        count: data.followUps.today,
        title: tCount('today.attention.followUpsToday', data.followUps.today),
        hint: t('today.attention.followUpsTodayHint'),
        link: '/panel/follow-ups',
        action: t('today.attention.open'),
      });
    }
    if (data.restock.count) {
      add({
        key: 'restock',
        tone: 'neutral',
        count: data.restock.count,
        title: tCount('today.attention.restock', data.restock.count),
        hint: data.restock.items
          .slice(0, 3)
          .map((item) =>
            t('today.attention.restockItem', {
              name: item.name,
              available: item.available,
              min: item.minQuantity,
            }),
          )
          .join(', '),
        link: '/panel/inventory',
        action: t('today.attention.open'),
      });
    }
    if (!data.cash.open) {
      add({
        key: 'cash',
        tone: 'warning',
        count: null,
        title: t('today.attention.cashClosed'),
        hint: t('today.attention.cashClosedHint'),
        link: '/panel/cash',
        action: t('today.attention.open'),
      });
    }
    return items;
  });

  protected readonly nextAppointmentId = computed(() => {
    const data = this.data();
    const now = this.now();
    const next = data?.appointments.items.find(
      (item) =>
        new Date(item.endsAt).getTime() > now &&
        (item.status === 'scheduled' || item.status === 'confirmed' || item.status === 'arrived'),
    );
    return next?.id ?? null;
  });

  protected readonly hiddenAppointments = computed(() => {
    const data = this.data();
    return data ? data.appointments.count - data.appointments.items.length : 0;
  });

  protected readonly cashOpenedAt = computed(() => {
    const cash = this.data()?.cash;
    return cash?.open && cash.openedAt ? clockTime(cash.openedAt, this.timezone()) : '';
  });

  constructor() {
    liveRefresh(
      'panel',
      [
        'reservation.updated',
        'appointment.updated',
        'sale.updated',
        'lab.updated',
        'stock.updated',
        'lead.created',
      ],
      () => this.refresh(),
    );
    effect(() => {
      const branchId = this.branchId();
      if (branchId !== null) untracked(() => void this.load(branchId));
    });
  }

  protected onBranches(branches: Branch[]): void {
    this.branches.set(branches);
    if (branches.length === 0) void this.load(undefined);
  }

  protected reload(): void {
    void this.load(this.branchId() ?? undefined);
  }

  protected startsIn(iso: string): string {
    return startsIn(iso, this.now());
  }

  private refresh(): Promise<void> {
    return this.load(this.branchId() ?? undefined);
  }

  private async load(branchId: number | undefined): Promise<void> {
    this.loading.set(this.data() === null);
    this.error.set('');
    try {
      this.data.set(await this.api.dashboard(branchId));
      this.now.set(Date.now());
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }
}
