import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { t } from '../../../core/i18n/i18n';
import { PublicBranch, PublicOpticaProfile, PublicProduct } from '../../../core/models/portal';
import { PortalApi } from '../../../core/services/portal-api';
import { apiErrorMessage, apiErrorStatus } from '../../../core/utils/format';
import { formatPhone, pesos, whatsappLink } from '../../../core/utils/mexico';
import {
  branchAddress,
  mapsLink,
  productAvailability,
  productTitle,
} from '../../../core/utils/portal';
import { ErrorNote } from '../../../shared/components/error-note/error-note';
import { Icon } from '../../../shared/components/icon/icon';
import { Modal } from '../../../shared/components/modal/modal';
import { PortalContactForm } from '../../../shared/components/portal-contact-form/portal-contact-form';
import { PortalReserve } from '../../../shared/components/portal-reserve/portal-reserve';
import { ProductGallery } from '../../../shared/components/product-gallery/product-gallery';

@Component({
  selector: 'app-portal-product',
  imports: [RouterLink, ErrorNote, Icon, Modal, PortalContactForm, PortalReserve, ProductGallery],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './product.html',
})
export class PortalProductPage {
  private readonly api = inject(PortalApi);
  protected readonly t = t;
  protected readonly pesos = pesos;
  protected readonly addressLine = branchAddress;
  protected readonly formatPhone = formatPhone;
  protected readonly mapsLink = mapsLink;
  protected readonly whatsappLink = whatsappLink;

  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => Number(params.get('id')))),
    { initialValue: 0 },
  );

  protected readonly product = signal<PublicProduct | null>(null);
  protected readonly optica = signal<PublicOpticaProfile | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notFound = signal(false);
  protected readonly reserving = signal(false);
  protected readonly asking = signal(false);

  protected readonly availability = computed(() => {
    const product = this.product();
    return product ? productAvailability(product) : 'out';
  });
  protected readonly heading = computed(() => {
    const product = this.product();
    return product ? productTitle(product) : '';
  });
  protected readonly canReserve = computed(
    () => !!this.product()?.reservable && this.availability() !== 'out',
  );

  protected readonly specs = computed(() => {
    const product = this.product();
    if (!product) return [];
    return [
      { key: 'brand', value: product.brand },
      { key: 'model', value: product.model },
      { key: 'color', value: product.color },
      { key: 'size', value: product.size },
      { key: 'material', value: product.material },
      { key: 'shape', value: product.shape },
      { key: 'gender', value: product.gender ? t(`portal.genders.${product.gender}`) : null },
    ].filter((item): item is { key: string; value: string } => !!item.value);
  });

  protected readonly branches = computed(() => {
    const product = this.product();
    const known = this.optica()?.branches ?? [];
    if (!product) return [];
    return product.availability.map((item) => ({
      ...item,
      branch: known.find((branch) => branch.id === item.branchId) ?? null,
    }));
  });

  constructor() {
    effect(() => void this.load(this.id()));
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    this.notFound.set(false);
    try {
      const product = await this.api.product(id);
      this.product.set(product);
      this.optica.set(await this.api.optica(product.optica.slug).catch(() => null));
    } catch (reason) {
      this.product.set(null);
      if (apiErrorStatus(reason) === 404) this.notFound.set(true);
      else this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected async refreshAvailability(): Promise<void> {
    try {
      this.product.set(await this.api.product(this.id()));
    } catch {
      // La hoja ya avisó que se agotó; la lista se actualiza en la próxima visita.
    }
  }

  protected askInstead(): void {
    this.reserving.set(false);
    this.asking.set(true);
  }

  protected whatsappHello(branch: PublicBranch): string {
    return whatsappLink(
      branch.whatsapp ?? '',
      t('portal.product.whatsappText', { name: this.product()?.name ?? '' }),
    );
  }
}
