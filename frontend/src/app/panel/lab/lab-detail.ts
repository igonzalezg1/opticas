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
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { LAB_BOARD_STATUSES, LabOrderDetail, LabOrderStatus } from '../../core/models/money';
import { Branch } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { liveRefresh } from '../../core/services/live-refresh';
import { MoneyApi } from '../../core/services/money-api';
import { Toasts } from '../../core/services/toast';
import { formatPhone, pesos } from '../../core/utils/mexico';
import {
  can,
  formatDateTime,
  formatLocalDate,
  labStatusBadge,
  labStatusIsClosed,
  nextLabStatus,
} from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { lensDetailIsEmpty } from '../../core/utils/sales';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { MoneyPrint } from '../../shared/components/money-print/money-print';
import { RxFile } from '../../shared/components/rx-file/rx-file';
import { RxView } from '../../shared/components/rx-view/rx-view';
import { ZelunkoSeal } from '../../shared/components/zelunko-seal/zelunko-seal';

type LabModal = 'edit' | 'cancel';

/** Una orden de laboratorio: la receta y las micas como las necesita el laboratorio. */
@Component({
  selector: 'app-lab-detail',
  imports: [
    FormsModule,
    RouterLink,
    ErrorNote,
    Icon,
    Modal,
    MoneyPrint,
    RxFile,
    RxView,
    ZelunkoSeal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lab-detail.html',
})
export class LabDetailPage {
  private readonly api = inject(MoneyApi);
  private readonly coreApi = inject(Api);
  private readonly auth = inject(Auth);
  private readonly route = inject(ActivatedRoute);
  private readonly toasts = inject(Toasts);

  protected readonly t = t;
  protected readonly pesos = pesos;
  protected readonly formatPhone = formatPhone;
  protected readonly formatLocalDate = formatLocalDate;
  protected readonly badge = labStatusBadge;
  protected readonly flow = LAB_BOARD_STATUSES;
  protected readonly lensIsEmpty = lensDetailIsEmpty;

  private readonly params = toSignal(this.route.paramMap);
  protected readonly order = signal<LabOrderDetail | null>(null);
  protected readonly branches = signal<Branch[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly actionError = signal('');
  protected readonly saving = signal(false);
  protected readonly modal = signal<LabModal | null>(null);

  protected statusChoice: LabOrderStatus | '' = '';
  protected statusNote = '';
  protected form = {
    labName: '',
    promisedOn: '',
    frameDescription: '',
    notes: '',
    design: '',
    material: '',
    treatments: '',
    tint: '',
    lensNotes: '',
  };

  protected readonly canManage = computed(() => can(this.auth.user()?.role, 'manageLab'));
  protected readonly isOwner = computed(() => this.auth.user()?.role === 'owner');
  protected readonly closed = computed(() => {
    const order = this.order();
    return !order || labStatusIsClosed(order.status);
  });
  protected readonly zone = computed(() => {
    const id = this.order()?.branchId;
    return this.branches().find((branch) => branch.id === id)?.timezone ?? 'America/Mexico_City';
  });
  protected readonly choices = computed(() => {
    const order = this.order();
    if (!order || this.closed()) return [];
    const index = LAB_BOARD_STATUSES.indexOf(order.status as (typeof LAB_BOARD_STATUSES)[number]);
    return LAB_BOARD_STATUSES.filter((_, position) =>
      this.isOwner() ? position !== index : position > index,
    );
  });

  constructor() {
    liveRefresh(
      'panel',
      ['lab.updated'],
      () => void this.refresh(),
      (event) => event.labOrderId === this.order()?.id,
    );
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
      this.setOrder(await this.api.labOrder(id));
    } catch (reason) {
      this.error.set(moneyErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  private async refresh(): Promise<void> {
    const id = this.order()?.id;
    if (!id || this.saving()) return;
    try {
      this.order.set(await this.api.labOrder(id));
    } catch {
      return;
    }
  }

  private setOrder(order: LabOrderDetail): void {
    this.order.set(order);
    const next = nextLabStatus(order.status);
    this.statusChoice = next ?? '';
    this.statusNote = '';
  }

  protected when(iso: string): string {
    return formatDateTime(iso, this.zone());
  }

  protected openEdit(): void {
    const order = this.order();
    if (!order) return;
    this.actionError.set('');
    this.form = {
      labName: order.labName ?? '',
      promisedOn: order.promisedOn ?? '',
      frameDescription: order.frameDescription ?? '',
      notes: order.notes ?? '',
      design: order.lensDetail.design ?? '',
      material: order.lensDetail.material ?? '',
      treatments: (order.lensDetail.treatments ?? []).join(', '),
      tint: order.lensDetail.tint ?? '',
      lensNotes: order.lensDetail.notes ?? '',
    };
    this.modal.set('edit');
  }

  protected openCancel(): void {
    this.actionError.set('');
    this.statusNote = '';
    this.modal.set('cancel');
  }

  protected closeModal(): void {
    this.modal.set(null);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.actionError.set('');
    try {
      await action();
    } catch (reason) {
      this.actionError.set(moneyErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }

  protected changeStatus(status: LabOrderStatus, note: string): Promise<void> {
    const order = this.order();
    if (!order) return Promise.resolve();
    return this.run(async () => {
      this.setOrder(await this.api.changeLabStatus(order.id, status, note.trim() || undefined));
      this.toasts.success(t('lab.detail.status.toast', { status: t(`lab.status.${status}`) }));
      this.closeModal();
    });
  }

  protected submitStatus(): Promise<void> {
    return this.statusChoice
      ? this.changeStatus(this.statusChoice, this.statusNote)
      : Promise.resolve();
  }

  protected saveEdit(): Promise<void> {
    const order = this.order();
    if (!order) return Promise.resolve();
    const form = this.form;
    const treatments = form.treatments
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    return this.run(async () => {
      this.setOrder(
        await this.api.updateLabOrder(order.id, {
          labName: form.labName.trim() || null,
          promisedOn: form.promisedOn || null,
          frameDescription: form.frameDescription.trim() || null,
          notes: form.notes.trim() || null,
          lensDetail: {
            design: form.design.trim() || null,
            material: form.material.trim() || null,
            treatments,
            tint: form.tint.trim() || null,
            notes: form.lensNotes.trim() || null,
          },
        }),
      );
      this.toasts.success(t('lab.detail.editModal.toast'));
      this.closeModal();
    });
  }

  protected print(): void {
    window.print();
  }
}
