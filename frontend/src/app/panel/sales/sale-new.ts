import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { ProductView, PRODUCT_KINDS } from '../../core/models/catalog';
import {
  CreateSalePayload,
  LensDetail,
  PatientExam,
  PatientOption,
  Prescription,
  ProductKind,
  StaffReservation,
  StoredFileRef,
} from '../../core/models/money';
import { Branch, StaffOption } from '../../core/models/models';
import { StockUpdatedEvent } from '../../core/models/realtime';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { Realtime } from '../../core/services/realtime';
import { MoneyApi } from '../../core/services/money-api';
import { Toasts } from '../../core/services/toast';
import { apiErrorCode, apiErrorStatus } from '../../core/utils/format';
import { formatPhone, pesos } from '../../core/utils/mexico';
import { can } from '../../core/utils/money';
import {
  CartLine,
  LENS_DESIGNS,
  LENS_MATERIALS,
  LENS_TREATMENTS,
  PaymentLine,
  cartLineFromProduct,
  cartLineToPayload,
  cartTotals,
  cashChange,
  copyPrescription,
  emptyPrescription,
  formatDiopter,
  hasCashPayment,
  isFree,
  lineTotal,
  needsPrescriptionFile,
  paymentLinesToPayload,
  paymentsTotal,
  prescriptionHasData,
  prescriptionProblem,
  remainingBalance,
  stockShortfall,
} from '../../core/utils/sales';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { RxEditor } from '../../shared/components/rx-editor/rx-editor';
import { RxFile } from '../../shared/components/rx-file/rx-file';
import { SalePatientPicker } from '../../shared/components/sale-patient-picker/sale-patient-picker';
import { SalePaymentLines } from '../../shared/components/sale-payment-lines/sale-payment-lines';
import { moneyErrorMessage } from '../../core/utils/money-errors';

let nextLineKey = 1;
const newKey = () => `line-${nextLineKey++}`;

const FREE_KINDS = PRODUCT_KINDS;

/** Punto de venta: arma la venta, la receta y el cobro en una sola pantalla. */
@Component({
  selector: 'app-sale-new',
  imports: [
    FormsModule,
    RouterLink,
    ErrorNote,
    Icon,
    Modal,
    RxEditor,
    RxFile,
    SalePatientPicker,
    SalePaymentLines,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sale-new.html',
})
export class SaleNewPage {
  private readonly api = inject(MoneyApi);
  private readonly coreApi = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toasts = inject(Toasts);
  private readonly realtime = inject(Realtime);

  protected readonly t = t;
  protected readonly pesos = pesos;
  protected readonly formatPhone = formatPhone;
  protected readonly formatDiopter = formatDiopter;
  protected readonly lineTotal = lineTotal;
  protected readonly isFree = isFree;
  protected readonly designs = LENS_DESIGNS;
  protected readonly materials = LENS_MATERIALS;
  protected readonly treatments = LENS_TREATMENTS;
  protected readonly freeKinds = FREE_KINDS;

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly paySection = viewChild<ElementRef<HTMLElement>>('paySection');
  private readonly rxSection = viewChild<ElementRef<HTMLElement>>('rxSection');

  protected readonly canSell = computed(() => can(this.auth.user()?.role, 'sell'));
  protected readonly canPickSeller = computed(() => can(this.auth.user()?.role, 'sellAsOther'));

  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly branches = signal<Branch[]>([]);
  protected readonly branchId = signal<number | null>(null);
  protected readonly branchLocked = computed(
    () => this.auth.user()?.branchId != null || this.reservation() !== null,
  );
  protected readonly staff = signal<StaffOption[]>([]);
  protected readonly sellerId = signal<number | null>(null);

  protected readonly patient = signal<PatientOption | null>(null);
  protected readonly reservation = signal<StaffReservation | null>(null);
  protected readonly reservationLoading = signal(false);

  protected readonly query = signal('');
  protected readonly results = signal<ProductView[]>([]);
  protected readonly activeIndex = signal(-1);
  protected readonly searching = signal(false);
  protected readonly searchNote = signal('');
  protected readonly lastAdded = signal('');

  protected readonly lines = signal<CartLine[]>([]);
  protected readonly generalDiscount = signal(0);
  protected readonly expanded = signal<string[]>([]);
  protected readonly freeOpen = signal(false);
  protected free = {
    kind: 'lens' as ProductKind,
    description: '',
    unitPrice: null as number | null,
    quantity: 1,
  };

  protected readonly rx = signal<Prescription>(emptyPrescription());
  protected readonly rxOpen = signal(false);
  protected readonly exams = signal<PatientExam[]>([]);
  protected readonly examId = signal<number | null>(null);
  protected readonly examNote = signal('');
  protected readonly rxFile = signal<StoredFileRef | null>(null);
  protected readonly rxFileError = signal('');

  protected readonly labOn = signal(false);
  protected labDraft = { labName: '', promisedOn: '', frameDescription: '', notes: '' };

  protected readonly notes = signal('');
  protected readonly payments = signal<PaymentLine[]>([]);

  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly cashPrompt = signal(false);
  protected readonly openingAmount = signal(0);
  protected readonly cashError = signal('');

  protected readonly totals = computed(() => cartTotals(this.lines(), this.generalDiscount()));
  protected readonly paid = computed(() => paymentsTotal(this.payments()));
  protected readonly balance = computed(() =>
    remainingBalance(this.totals().total, this.payments()),
  );
  protected readonly change = computed(() => cashChange(this.payments()));
  protected readonly hasRx = computed(() => prescriptionHasData(this.rx()));
  protected readonly rxProblem = computed(() => prescriptionProblem(this.rx()));
  protected readonly fileMissing = computed(() =>
    needsPrescriptionFile({
      prescription: this.rx(),
      examId: this.examId(),
      fileId: this.rxFile()?.id,
    }),
  );
  protected readonly prefill = computed(() => {
    const reservation = this.reservation();
    return reservation
      ? { name: reservation.customerName, phone: reservation.customerPhone }
      : null;
  });

  protected readonly itemsProblem = computed(() => {
    const lines = this.lines();
    if (!lines.length) return 'noItems';
    if (lines.some((line) => isFree(line) && (!line.description.trim() || line.unitPrice <= 0)))
      return 'itemIncomplete';
    if (lines.some((line) => stockShortfall(lines, line) > 0)) return 'stock';
    if (this.rxProblem()) return 'rx';
    return '';
  });

  protected readonly saleProblem = computed(() => {
    const base = this.itemsProblem();
    if (base) return base;
    if (this.fileMissing()) return 'rxFile';
    if (this.labOn() && !this.hasRx()) return 'labRx';
    if (this.paid() > this.totals().total) return 'exceeds';
    if (
      this.payments().some(
        (line) => line.method === 'cash' && line.received !== null && line.received < line.amount,
      )
    )
      return 'cashReceived';
    return '';
  });

  protected readonly chargeLabel = computed(() => {
    const paid = this.paid();
    const total = this.totals().total;
    if (paid <= 0) return t('sales.pos.actions.saveOpen');
    if (paid >= total) return t('sales.pos.actions.charge', { amount: pesos(paid) });
    return t('sales.pos.actions.chargeAdvance', { amount: pesos(paid) });
  });

  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private searchGeneration = 0;

  constructor() {
    void this.load();
    this.realtime
      .on('panel', 'stock.updated')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => this.applyStock(event));
    this.realtime
      .resync('panel')
      .pipe(takeUntilDestroyed())
      .subscribe(() => void this.refreshStock());

    effect(() => {
      if (this.rxFile()) {
        untracked(() => {
          this.rxFileError.set('');
          if (this.error() === t('sales.pos.problems.rxFile')) this.error.set('');
        });
      }
    });

    effect(() => {
      const patient = this.patient();
      untracked(() => void this.loadExams(patient));
    });
  }

  private async load(): Promise<void> {
    try {
      const user = this.auth.user();
      const [branches, staff] = await Promise.all([
        this.coreApi.branches(),
        this.coreApi.staffOptions(),
      ]);
      const active = branches.filter((branch) => branch.active);
      this.branches.set(active);
      this.staff.set(
        staff.filter((member) => ['owner', 'seller', 'cashier'].includes(member.role)),
      );
      this.sellerId.set(user?.id ?? null);
      this.branchId.set(user?.branchId ?? active[0]?.id ?? null);

      const reservationId = Number(this.route.snapshot.queryParamMap.get('reservationId'));
      if (reservationId) await this.loadReservation(reservationId);
    } catch (reason) {
      this.loadError.set(moneyErrorMessage(reason));
    } finally {
      this.loading.set(false);
      queueMicrotask(() => this.focusSearch());
    }
  }

  private async loadReservation(id: number): Promise<void> {
    this.reservationLoading.set(true);
    try {
      const reservation = await this.api.reservation(id);
      if (!['pending', 'confirmed'].includes(reservation.status)) {
        this.error.set(t('sales.errors.RESERVATION_INACTIVE'));
        return;
      }
      this.reservation.set(reservation);
      this.branchId.set(reservation.branch.id);
      const [product, patient] = await Promise.all([
        this.api.product(reservation.product.id, reservation.branch.id),
        reservation.patientId ? this.api.patient(reservation.patientId) : Promise.resolve(null),
      ]);
      const line = cartLineFromProduct(product, newKey());
      this.lines.set([
        {
          ...line,
          quantity: reservation.quantity,
          available: line.available === null ? null : line.available + reservation.quantity,
        },
      ]);
      this.patient.set(patient);
    } catch (reason) {
      this.error.set(t('sales.pos.reservation.loadError') + ' ' + moneyErrorMessage(reason));
    } finally {
      this.reservationLoading.set(false);
    }
  }

  private async loadExams(patient: PatientOption | null): Promise<void> {
    this.exams.set([]);
    this.examNote.set('');
    if (!patient) {
      this.examId.set(null);
      return;
    }
    try {
      this.exams.set(await this.api.patientExams(patient.id));
    } catch {
      this.exams.set([]);
    }
  }

  private async refreshStock(): Promise<void> {
    const branchId = this.branchId() ?? undefined;
    const ids = [
      ...new Set(this.lines().flatMap((line) => (line.productId ? [line.productId] : []))),
    ];
    const held = this.reservation();
    await Promise.all(
      ids.map(async (id) => {
        try {
          const product = await this.api.product(id, branchId);
          if (!product.tracksStock) return;
          const extra = held && held.product.id === id ? held.quantity : 0;
          this.lines.update((lines) =>
            lines.map((line) =>
              line.productId === id
                ? { ...line, available: product.stock.available + extra }
                : line,
            ),
          );
        } catch {
          return;
        }
      }),
    );
  }

  private applyStock(event: StockUpdatedEvent): void {
    if (event.branchId !== this.branchId()) return;
    const reserved = this.reservation();
    const held = reserved && reserved.product.id === event.productId ? reserved.quantity : 0;
    const touched = this.lines().filter(
      (line) => line.productId === event.productId && line.available !== null,
    );
    if (!touched.length) return;
    this.lines.update((lines) =>
      lines.map((line) =>
        line.productId === event.productId && line.available !== null
          ? { ...line, available: event.available + held }
          : line,
      ),
    );
    if (this.lines().some((line) => line.productId === event.productId && this.shortfall(line) > 0))
      this.toasts.error(t('sales.pos.items.stockChanged', { name: touched[0].description }));
  }

  private focusSearch(): void {
    this.searchInput()?.nativeElement.focus();
  }

  protected examLabel(exam: PatientExam): string {
    const date = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(
      new Date(exam.examinedAt),
    );
    const eye = (rx: Prescription['od']) => formatDiopter(rx.sphere);
    return t('sales.pos.rx.examOption', {
      date,
      summary: `${eye(exam.prescription.od)} / ${eye(exam.prescription.os)}`,
    });
  }

  protected pickExam(value: string): void {
    const exam = this.exams().find((candidate) => String(candidate.id) === value);
    if (!exam) return;
    this.rx.set(copyPrescription(exam.prescription));
    this.examId.set(exam.id);
    this.rxOpen.set(true);
    this.examNote.set(
      t('sales.pos.rx.examLoaded', {
        date: new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(
          new Date(exam.examinedAt),
        ),
      }),
    );
  }

  protected removeRx(): void {
    this.rx.set(emptyPrescription());
    this.examId.set(null);
    this.examNote.set('');
    this.rxFile.set(null);
    this.rxFileError.set('');
    this.rxOpen.set(false);
    this.labOn.set(false);
  }

  protected onBranch(value: number): void {
    this.branchId.set(Number(value));
    this.lines.set([]);
    this.results.set([]);
  }

  protected onQuery(value: string): void {
    this.query.set(value);
    this.searchNote.set('');
    this.activeIndex.set(-1);
    clearTimeout(this.searchTimer);
    const text = value.trim();
    if (text.length < 2) {
      this.results.set([]);
      this.searching.set(false);
      return;
    }
    this.searching.set(true);
    this.searchTimer = setTimeout(() => void this.search(text), 250);
  }

  private async search(text: string): Promise<ProductView[]> {
    const current = ++this.searchGeneration;
    try {
      const page = await this.api.searchProducts(text, this.branchId() ?? undefined);
      if (current !== this.searchGeneration) return [];
      this.results.set(page.items);
      this.searchNote.set(page.items.length ? '' : t('sales.pos.items.noResults'));
      return page.items;
    } catch (reason) {
      if (current === this.searchGeneration) this.searchNote.set(moneyErrorMessage(reason));
      return [];
    } finally {
      if (current === this.searchGeneration) this.searching.set(false);
    }
  }

  protected moveActive(step: number, event: Event): void {
    const count = this.results().length;
    if (!count) return;
    event.preventDefault();
    this.activeIndex.update((index) =>
      step > 0 ? (index + 1) % count : index <= 0 ? count - 1 : index - 1,
    );
  }

  protected async onEnter(event: Event): Promise<void> {
    event.preventDefault();
    const text = this.query().trim();
    if (!text) return;
    const active = this.results()[this.activeIndex()];
    if (active) {
      this.addProduct(active);
      return;
    }
    clearTimeout(this.searchTimer);
    this.searching.set(true);
    try {
      const product = await this.api.lookupProduct(text, this.branchId() ?? undefined);
      this.addProduct(product);
      return;
    } catch (reason) {
      if (apiErrorStatus(reason) !== 404) {
        this.searching.set(false);
        this.searchNote.set(moneyErrorMessage(reason));
        return;
      }
    }
    const found = await this.search(text);
    if (found.length === 1) this.addProduct(found[0]);
    else if (!found.length) this.searchNote.set(t('sales.pos.items.notFound', { code: text }));
  }

  protected addProduct(product: ProductView): void {
    this.lines.update((lines) => {
      const same = lines.find(
        (line) => line.productId === product.id && !Object.keys(line.lensDetail).length,
      );
      if (same) {
        return lines.map((line) =>
          line.key === same.key ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [...lines, cartLineFromProduct(product, newKey())];
    });
    this.query.set('');
    this.results.set([]);
    this.activeIndex.set(-1);
    this.searchNote.set('');
    this.searching.set(false);
    this.lastAdded.set(t('sales.pos.items.added', { name: product.name }));
    this.focusSearch();
  }

  protected addFree(): void {
    const price = this.free.unitPrice ?? 0;
    if (!this.free.description.trim() || price <= 0) return;
    this.lines.update((lines) => [
      ...lines,
      {
        key: newKey(),
        productId: null,
        kind: this.free.kind,
        description: this.free.description.trim(),
        sku: null,
        quantity: Math.max(1, Math.floor(this.free.quantity || 1)),
        unitPrice: price,
        discount: 0,
        lensDetail: {},
        available: null,
      },
    ]);
    this.lastAdded.set(t('sales.pos.items.added', { name: this.free.description.trim() }));
    this.free = { kind: 'lens', description: '', unitPrice: null, quantity: 1 };
    this.freeOpen.set(false);
  }

  protected patchLine(key: string, changes: Partial<CartLine>): void {
    this.lines.update((lines) =>
      lines.map((line) => (line.key === key ? { ...line, ...changes } : line)),
    );
  }

  protected setQuantity(line: CartLine, value: number | null): void {
    this.patchLine(line.key, { quantity: Math.max(1, Math.floor(value ?? 1)) });
  }

  protected setDiscount(line: CartLine, value: number | null): void {
    const gross = line.quantity * line.unitPrice;
    this.patchLine(line.key, { discount: Math.min(Math.max(0, value ?? 0), gross) });
  }

  protected removeLine(key: string): void {
    this.lines.update((lines) => lines.filter((line) => line.key !== key));
  }

  protected shortfall(line: CartLine): number {
    return stockShortfall(this.lines(), line);
  }

  protected toggleExpanded(key: string): void {
    this.expanded.update((keys) =>
      keys.includes(key) ? keys.filter((other) => other !== key) : [...keys, key],
    );
  }

  protected patchLens(line: CartLine, changes: Partial<LensDetail>): void {
    this.patchLine(line.key, { lensDetail: { ...line.lensDetail, ...changes } });
  }

  protected hasTreatment(line: CartLine, label: string): boolean {
    return (line.lensDetail.treatments ?? []).includes(label);
  }

  protected toggleTreatment(line: CartLine, label: string): void {
    const current = line.lensDetail.treatments ?? [];
    this.patchLens(line, {
      treatments: current.includes(label)
        ? current.filter((item) => item !== label)
        : [...current, label],
    });
  }

  protected toggleLab(on: boolean): void {
    this.labOn.set(on);
    if (on && !this.labDraft.frameDescription) {
      const frame = this.lines().find(
        (line) => line.kind === 'frame' || line.kind === 'sunglasses',
      );
      if (frame) this.labDraft.frameDescription = frame.description;
    }
  }

  protected goToRx(): void {
    this.rxSection()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected goToPay(): void {
    this.paySection()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private buildPayload(mode: 'quote' | 'sale'): CreateSalePayload {
    const reservation = this.reservation();
    const patient = this.patient();
    const payload: CreateSalePayload = {
      status: mode,
      items: this.lines().map(cartLineToPayload),
    };
    const branchId = this.branchId();
    if (branchId) payload.branchId = branchId;
    if (patient) payload.patientId = patient.id;
    const sellerId = this.sellerId();
    if (this.canPickSeller() && sellerId && sellerId !== this.auth.user()?.id)
      payload.sellerId = sellerId;
    if (this.hasRx()) {
      payload.prescription = this.rx();
      const examId = this.examId();
      if (examId) payload.examId = examId;
      const fileId = this.rxFile()?.id;
      if (fileId) payload.prescriptionFileId = fileId;
    }
    if (this.totals().discount > 0) payload.discount = this.totals().discount;
    if (this.notes().trim()) payload.notes = this.notes().trim();
    if (mode === 'sale') {
      if (reservation) payload.reservationId = reservation.id;
      const payments = paymentLinesToPayload(this.payments());
      if (payments.length) payload.payments = payments;
      if (this.labOn() && this.hasRx()) {
        const draft = this.labDraft;
        payload.labOrder = {
          ...(draft.labName.trim() ? { labName: draft.labName.trim() } : {}),
          ...(draft.promisedOn ? { promisedOn: draft.promisedOn } : {}),
          ...(draft.frameDescription.trim()
            ? { frameDescription: draft.frameDescription.trim() }
            : {}),
          ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
        };
      }
    }
    return payload;
  }

  protected async submit(mode: 'quote' | 'sale'): Promise<void> {
    if (this.saving()) return;
    this.error.set('');
    this.rxFileError.set('');
    const problem = mode === 'quote' ? this.itemsProblem() : this.saleProblem();
    if (problem) {
      this.error.set(t(`sales.pos.problems.${problem}`));
      if (problem === 'rxFile') {
        this.rxFileError.set(t('sales.pos.rx.fileMissing'));
        this.goToRx();
      }
      return;
    }
    this.saving.set(true);
    try {
      if (mode === 'sale' && hasCashPayment(this.payments())) {
        const cash = await this.api.currentCash(this.branchId() ?? undefined);
        if (!cash) {
          this.cashPrompt.set(true);
          return;
        }
      }
      const change = this.change();
      const sale = await this.api.createSale(this.buildPayload(mode));
      if (mode === 'quote') this.toasts.success(t('sales.pos.toasts.quote', { folio: sale.folio }));
      else if (change > 0)
        this.toasts.success(
          t('sales.pos.toasts.saleChange', { folio: sale.folio, change: pesos(change) }),
        );
      else this.toasts.success(t('sales.pos.toasts.sale', { folio: sale.folio }));
      await this.router.navigate(['/panel/sales', sale.id]);
    } catch (reason) {
      const code = apiErrorCode(reason);
      if (code === 'CASH_CLOSED') this.cashPrompt.set(true);
      else if (code === 'PRESCRIPTION_FILE_REQUIRED' || code === 'FILE_NOT_FOUND') {
        this.rxFileError.set(moneyErrorMessage(reason));
        this.goToRx();
      } else this.error.set(moneyErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }

  protected async openCashAndCharge(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.cashError.set('');
    try {
      await this.api.openCash({
        branchId: this.branchId() ?? undefined,
        openingAmount: Math.max(0, this.openingAmount() || 0),
      });
      this.cashPrompt.set(false);
    } catch (reason) {
      if (apiErrorCode(reason) !== 'CASH_ALREADY_OPEN') {
        this.cashError.set(moneyErrorMessage(reason));
        this.saving.set(false);
        return;
      }
      this.cashPrompt.set(false);
    }
    this.saving.set(false);
    await this.submit('sale');
  }
}
