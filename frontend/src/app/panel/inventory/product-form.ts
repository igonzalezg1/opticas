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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { t } from '../../core/i18n/i18n';
import {
  CreateProductPayload,
  MovementView,
  PRODUCT_GENDERS,
  PRODUCT_KINDS,
  ProductDetailView,
  ProductGender,
  ProductImage,
  ProductKind,
  ProductPayload,
  TryOnImage,
} from '../../core/models/catalog';
import { Branch } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { mediaUrl } from '../../core/services/api-client';
import { Auth } from '../../core/services/auth';
import { CatalogApi } from '../../core/services/catalog-api';
import { liveRefresh } from '../../core/services/live-refresh';
import { Toasts } from '../../core/services/toast';
import {
  moveItem,
  parseAmount,
  ProductFormError,
  stockLevel,
  validateProductForm,
} from '../../core/utils/catalog';
import { sessionWhen } from '../../core/utils/dates';
import { apiErrorCode, apiErrorMessage, apiErrorStatus } from '../../core/utils/format';
import { readImageFile } from '../../core/utils/images';
import { parseFrameWidth, TRY_ON_KINDS } from '../../core/utils/try-on';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Checkbox } from '../../shared/components/checkbox/checkbox';
import { Icon } from '../../shared/components/icon/icon';
import { StockChange, StockDialog, StockMode } from './stock-dialog';
import { TryOnPhotos } from './try-on-photos';

const MAX_PHOTOS = 10;

interface FormModel {
  kind: ProductKind;
  name: string;
  brand: string;
  model: string;
  color: string;
  size: string;
  material: string;
  shape: string;
  gender: ProductGender | '';
  description: string;
  sku: string;
  barcode: string;
  price: string;
  cost: string;
  tracksStock: boolean;
  published: boolean;
  active: boolean;
  initialBranchId: number;
  initialQuantity: string;
  initialMinimum: string;
}

const emptyForm = (): FormModel => ({
  kind: 'frame',
  name: '',
  brand: '',
  model: '',
  color: '',
  size: '',
  material: '',
  shape: '',
  gender: '',
  description: '',
  sku: '',
  barcode: '',
  price: '',
  cost: '',
  tracksStock: true,
  published: false,
  active: true,
  initialBranchId: 0,
  initialQuantity: '',
  initialMinimum: '',
});

@Component({
  selector: 'app-product-form',
  imports: [FormsModule, RouterLink, Checkbox, ErrorNote, Icon, StockDialog, TryOnPhotos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product-form.html',
})
export class ProductFormPage {
  private readonly catalog = inject(CatalogApi);
  private readonly api = inject(Api);
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly kinds = PRODUCT_KINDS;
  protected readonly genders = PRODUCT_GENDERS;
  protected readonly maxPhotos = MAX_PHOTOS;
  protected readonly stockLevel = stockLevel;

  private readonly idParam = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id'))),
    { initialValue: null },
  );
  protected readonly productId = computed(() => {
    const id = Number(this.idParam());
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  protected readonly isNew = computed(() => this.productId() === null);

  protected readonly canEdit = computed(() => this.auth.user()?.role === 'owner');
  protected readonly canMoveStock = computed(() =>
    ['owner', 'seller'].includes(this.auth.user()?.role ?? ''),
  );
  protected readonly canEditCost = computed(() => this.auth.user()?.role === 'owner');

  protected form = emptyForm();
  protected readonly product = signal<ProductDetailView | null>(null);
  protected readonly images = signal<ProductImage[]>([]);
  protected readonly tryOnFront = signal<TryOnImage | null>(null);
  protected readonly tryOnSide = signal<TryOnImage | null>(null);
  protected readonly frameWidth = signal('');
  protected readonly kind = signal<ProductKind>('frame');
  protected readonly canTryOn = computed(() => TRY_ON_KINDS.includes(this.kind()));
  protected readonly branches = signal<Branch[]>([]);
  protected readonly movements = signal<MovementView[]>([]);
  protected readonly opticaPublished = signal(true);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly loadError = signal('');
  protected readonly saving = signal(false);
  protected readonly uploading = signal(false);
  protected readonly formError = signal('');
  protected readonly submitted = signal(false);
  protected readonly errors = signal<ProductFormError[]>([]);
  protected readonly skuTaken = signal(false);

  protected readonly dialogMode = signal<StockMode | null>(null);
  protected readonly dialogBranchId = signal<number | null>(null);

  protected readonly activeBranches = computed(() =>
    this.branches().filter((branch) => branch.active),
  );
  protected readonly showPublishWarning = computed(
    () => this.form.published && !this.opticaPublished(),
  );
  protected readonly timezones = computed(
    () => new Map(this.branches().map((branch) => [branch.id, branch.timezone])),
  );
  protected readonly visibleBranches = computed(() => {
    const product = this.product();
    const mine = this.auth.user()?.branchId;
    if (!product) return [];
    return mine == null
      ? product.branches
      : product.branches.filter((item) => item.branchId === mine);
  });

  constructor() {
    effect(() => void this.load(this.productId()));
    liveRefresh(
      'panel',
      ['stock.updated'],
      () => this.refreshStock(),
      (event) => event.productId === this.productId(),
    );
  }

  private async load(id: number | null): Promise<void> {
    this.loading.set(true);
    this.notFound.set(false);
    this.loadError.set('');
    this.skuTaken.set(false);
    try {
      const [branches, optica] = await Promise.all([
        this.api.branches(),
        this.api.optica().catch(() => null),
      ]);
      this.branches.set(branches);
      this.opticaPublished.set(optica?.published ?? true);
      if (id === null) {
        this.form = emptyForm();
        this.form.initialBranchId =
          this.auth.user()?.branchId ?? branches.find((branch) => branch.active)?.id ?? 0;
        this.images.set([]);
        this.tryOnFront.set(null);
        this.tryOnSide.set(null);
        this.frameWidth.set('');
        this.kind.set(this.form.kind);
        this.product.set(null);
      } else {
        const product = await this.catalog.product(id);
        this.apply(product);
        void this.loadMovements(id);
      }
    } catch (reason) {
      if (apiErrorStatus(reason) === 404) this.notFound.set(true);
      else this.loadError.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  private async refreshStock(): Promise<void> {
    const id = this.productId();
    if (id === null || this.loading()) return;
    try {
      this.product.set(await this.catalog.product(id));
    } catch {
      // La existencia se ve al recargar.
    }
  }

  private apply(product: ProductDetailView): void {
    this.product.set(product);
    this.images.set(product.images);
    this.tryOnFront.set(product.tryOn.front);
    this.tryOnSide.set(product.tryOn.side);
    this.frameWidth.set(
      product.tryOn.frameWidthMm === null ? '' : String(product.tryOn.frameWidthMm),
    );
    this.kind.set(product.kind);
    this.form = {
      kind: product.kind,
      name: product.name,
      brand: product.brand ?? '',
      model: product.model ?? '',
      color: product.color ?? '',
      size: product.size ?? '',
      material: product.material ?? '',
      shape: product.shape ?? '',
      gender: product.gender ?? '',
      description: product.description ?? '',
      sku: product.sku ?? '',
      barcode: product.barcode ?? '',
      price: String(product.price),
      cost: product.cost != null ? String(product.cost) : '',
      tracksStock: product.tracksStock,
      published: product.published,
      active: product.active,
      initialBranchId: 0,
      initialQuantity: '',
      initialMinimum: '',
    };
  }

  private async loadMovements(id: number): Promise<void> {
    try {
      this.movements.set((await this.catalog.movements({ productId: id, limit: 8 })).items);
    } catch {
      this.movements.set([]);
    }
  }

  protected has(error: ProductFormError): boolean {
    return this.submitted() && this.errors().includes(error);
  }

  protected image(image: ProductImage): string | null {
    return mediaUrl(image.url);
  }

  protected async onFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []).slice(0, MAX_PHOTOS - this.images().length);
    input.value = '';
    if (files.length === 0 || this.uploading()) return;
    this.uploading.set(true);
    this.formError.set('');
    try {
      for (const file of files) {
        const stored = await this.api.uploadImage(await readImageFile(file));
        this.images.update((list) => [...list, { id: stored.id, url: stored.url }]);
      }
    } catch (reason) {
      this.formError.set(apiErrorMessage(reason));
    } finally {
      this.uploading.set(false);
    }
  }

  protected movePhoto(index: number, delta: number): void {
    this.images.update((list) => moveItem(list, index, index + delta));
  }

  protected removePhoto(index: number): void {
    this.images.update((list) => list.filter((_, position) => position !== index));
  }

  protected async save(): Promise<void> {
    if (this.saving() || !this.canEdit()) return;
    this.submitted.set(true);
    this.formError.set('');
    this.skuTaken.set(false);
    const form = this.form;
    const errors = validateProductForm(
      {
        kind: form.kind,
        name: form.name,
        price: form.price,
        cost: form.cost,
        tracksStock: this.isNew() ? form.tracksStock : false,
        initialQuantity: form.initialQuantity,
        initialMinimum: form.initialMinimum,
      },
      this.canEditCost(),
    );
    this.errors.set(errors);
    if (errors.length > 0 || parseFrameWidth(this.frameWidth()) === undefined) {
      this.formError.set(t('inventory.form.errors.required'));
      return;
    }
    this.saving.set(true);
    const payload = this.payload();
    try {
      if (this.isNew()) {
        const create: CreateProductPayload = {
          ...payload,
          kind: form.kind,
          name: form.name.trim(),
          price: parseAmount(form.price) ?? 0,
        };
        const quantity = form.initialQuantity.trim();
        if (form.tracksStock && (quantity !== '' || form.initialMinimum.trim() !== '')) {
          create.initialStock = {
            branchId: form.initialBranchId || undefined,
            quantity: Number(quantity || 0),
            minQuantity: form.initialMinimum.trim() ? Number(form.initialMinimum) : undefined,
          };
        }
        const created = await this.catalog.createProduct(create);
        this.toasts.success(t('inventory.toasts.created'));
        if (created.published && !this.opticaPublished()) {
          this.toasts.info(t('inventory.toasts.opticaHidden'));
        }
        await this.router.navigate(['/panel/inventory', created.id]);
      } else {
        const updated = await this.catalog.updateProduct(this.productId()!, payload);
        this.apply(updated);
        this.submitted.set(false);
        this.toasts.success(t('inventory.toasts.saved'));
        void this.loadMovements(updated.id);
      }
    } catch (reason) {
      if (apiErrorCode(reason) === 'SKU_TAKEN') {
        this.skuTaken.set(true);
        this.formError.set(t('inventory.form.errors.SKU_TAKEN'));
      } else {
        this.formError.set(apiErrorMessage(reason));
      }
    } finally {
      this.saving.set(false);
    }
  }

  private payload(): ProductPayload {
    const form = this.form;
    const payload: ProductPayload = {
      kind: form.kind,
      name: form.name.trim(),
      price: parseAmount(form.price) ?? 0,
      sku: form.sku.trim(),
      barcode: form.barcode.trim(),
      brand: form.brand.trim(),
      model: form.model.trim(),
      color: form.color.trim(),
      size: form.size.trim(),
      material: form.material.trim(),
      shape: form.shape.trim(),
      description: form.description.trim(),
      published: form.published,
      active: form.active,
      imageIds: this.images().map((image) => image.id),
      tryOnFrontImageId: this.tryOnFront()?.id ?? null,
      tryOnSideImageId: this.tryOnSide()?.id ?? null,
      frameWidthMm: parseFrameWidth(this.frameWidth()) ?? null,
    };
    if (form.gender) payload.gender = form.gender;
    if (this.isNew()) payload.tracksStock = form.tracksStock;
    if (this.canEditCost()) {
      const cost = parseAmount(form.cost);
      if (cost !== null) payload.cost = cost;
    }
    if (this.isNew()) {
      for (const key of [
        'sku',
        'barcode',
        'brand',
        'model',
        'color',
        'size',
        'material',
        'shape',
        'description',
      ] as const) {
        if (payload[key] === '') delete payload[key];
      }
    }
    return payload;
  }

  protected openDialog(mode: StockMode, branchId: number | null): void {
    this.dialogBranchId.set(branchId);
    this.dialogMode.set(mode);
  }

  protected async onStockSaved(change: StockChange): Promise<void> {
    this.dialogMode.set(null);
    this.toasts.success(
      t(
        change.mode === 'transfer' ? 'inventory.toasts.transferred' : 'inventory.toasts.stockSaved',
      ),
    );
    const id = this.productId();
    if (id === null) return;
    try {
      this.product.set(await this.catalog.product(id));
    } catch {
      // La existencia se ve al recargar.
    }
    void this.loadMovements(id);
  }

  protected movementWhen(movement: MovementView): string {
    return sessionWhen(
      movement.createdAt,
      this.timezones().get(movement.branchId) ?? 'America/Mexico_City',
    );
  }

  protected signed(quantity: number): string {
    return quantity > 0 ? `+${quantity}` : String(quantity);
  }
}
