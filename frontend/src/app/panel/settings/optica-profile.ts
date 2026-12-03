import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../core/i18n/i18n';
import { Branch, FiscalData, Optica } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { mediaUrl } from '../../core/services/api-client';
import { Toasts } from '../../core/services/toast';
import { INVOICING_ENABLED } from '../../core/utils/features';
import { apiErrorMessage } from '../../core/utils/format';
import { readImageFile } from '../../core/utils/images';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';

const EMPTY_FISCAL: FiscalData = {
  rfc: '',
  legalName: '',
  taxRegime: '',
  cfdiUse: 'G03',
  postalCode: '',
};

/** El perfil público de la óptica, las reglas de sus apartados y sus datos fiscales. */
@Component({
  selector: 'app-optica-profile',
  imports: [FormsModule, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './optica-profile.html',
})
export class OpticaProfilePage {
  private readonly api = inject(Api);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly invoicing = INVOICING_ENABLED;

  protected readonly optica = signal<Optica | null>(null);
  private readonly branches = signal<Branch[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly uploading = signal(false);
  protected readonly error = signal('');

  protected form = {
    name: '',
    description: '',
    phone: '',
    whatsapp: '',
    contactEmail: '',
    website: '',
    reservationHours: 48,
    maxActiveReservations: 2,
  };
  protected fiscal: FiscalData = { ...EMPTY_FISCAL };

  protected readonly logoUrl = computed(() => {
    const id = this.optica()?.logoImageId;
    return id ? mediaUrl(`/api/media/${id}`) : null;
  });
  /** Sin estado y ciudad en alguna sucursal la gente no podría encontrarla. */
  protected readonly canPublish = computed(() =>
    this.branches().some((branch) => branch.active && branch.state && branch.city),
  );
  protected readonly publicPath = computed(() => `/opticas/${this.optica()?.slug ?? ''}`);

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [optica, branches] = await Promise.all([this.api.optica(), this.api.branches()]);
      this.branches.set(branches);
      this.apply(optica);
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  private apply(optica: Optica): void {
    this.optica.set(optica);
    this.form = {
      name: optica.name,
      description: optica.description ?? '',
      phone: optica.phone ?? '',
      whatsapp: optica.whatsapp ?? '',
      contactEmail: optica.contactEmail ?? '',
      website: optica.website ?? '',
      reservationHours: optica.reservationHours,
      maxActiveReservations: optica.maxActiveReservations,
    };
    this.fiscal = { ...EMPTY_FISCAL, ...(optica.fiscal ?? {}) };
  }

  protected async togglePublished(): Promise<void> {
    const optica = this.optica();
    if (!optica || this.saving()) return;
    await this.patch({ published: !optica.published });
  }

  protected async pickLogo(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.uploading.set(true);
    this.error.set('');
    try {
      const image = await this.api.uploadImage(await readImageFile(file));
      await this.patch({ logoImageId: image.id });
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.uploading.set(false);
    }
  }

  protected removeLogo(): Promise<void> {
    return this.patch({ logoImageId: null });
  }

  protected async save(): Promise<void> {
    const fiscalValues = [
      this.fiscal.rfc,
      this.fiscal.legalName,
      this.fiscal.taxRegime,
      this.fiscal.postalCode,
    ].map((value) => value.trim());
    const filled = fiscalValues.filter(Boolean).length;
    if (filled !== 0 && filled !== fiscalValues.length) {
      this.error.set(t('settings.optica.fiscalIncomplete'));
      return;
    }
    await this.patch({
      name: this.form.name.trim(),
      description: this.form.description.trim() || null,
      phone: this.form.phone.trim() || null,
      whatsapp: this.form.whatsapp.trim() || null,
      contactEmail: this.form.contactEmail.trim() || null,
      website: this.form.website.trim() || null,
      reservationHours: Number(this.form.reservationHours),
      maxActiveReservations: Number(this.form.maxActiveReservations),
      fiscal: filled
        ? {
            rfc: this.fiscal.rfc.trim().toUpperCase(),
            legalName: this.fiscal.legalName.trim(),
            taxRegime: this.fiscal.taxRegime.trim(),
            cfdiUse: this.fiscal.cfdiUse || 'G03',
            postalCode: this.fiscal.postalCode.trim(),
          }
        : null,
    });
  }

  private async patch(changes: Parameters<Api['updateOptica']>[0]): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    try {
      const current = this.optica();
      const updated = await this.api.updateOptica(changes);
      // Un cambio suelto (publicar, logo) no debe pisar lo que se está escribiendo en el formulario.
      if (current && Object.keys(changes).length <= 1) this.optica.set(updated);
      else this.apply(updated);
      this.toasts.success(t('settings.optica.saved'));
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }
}
