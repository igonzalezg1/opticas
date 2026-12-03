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
import { PublicBranch, PublicOpticaProfile } from '../../../core/models/portal';
import { mediaUrl } from '../../../core/services/api-client';
import { PortalApi } from '../../../core/services/portal-api';
import { apiErrorMessage, apiErrorStatus } from '../../../core/utils/format';
import { pointOf } from '../../../core/utils/map';
import { formatPhone, whatsappLink } from '../../../core/utils/mexico';
import { branchAddress, mapsLink } from '../../../core/utils/portal';
import { Avatar } from '../../../shared/components/avatar/avatar';
import { ErrorNote } from '../../../shared/components/error-note/error-note';
import { Icon } from '../../../shared/components/icon/icon';
import { LocationMap } from '../../../shared/components/location-map/location-map';
import { PortalCatalog } from '../../../shared/components/portal-catalog/portal-catalog';
import { PortalContactForm } from '../../../shared/components/portal-contact-form/portal-contact-form';

@Component({
  selector: 'app-portal-optica',
  imports: [RouterLink, Avatar, ErrorNote, Icon, LocationMap, PortalCatalog, PortalContactForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './optica.html',
})
export class PortalOpticaPage {
  private readonly api = inject(PortalApi);
  protected readonly t = t;
  protected readonly addressLine = branchAddress;
  protected readonly formatPhone = formatPhone;
  protected readonly mapsLink = mapsLink;
  protected readonly pointOf = pointOf;

  private readonly slug = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('slug') ?? '')),
    { initialValue: '' },
  );

  protected readonly optica = signal<PublicOpticaProfile | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notFound = signal(false);
  protected readonly logo = computed(() => mediaUrl(this.optica()?.logoUrl));

  constructor() {
    effect(() => void this.load(this.slug()));
  }

  private async load(slug: string): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    this.notFound.set(false);
    try {
      this.optica.set(await this.api.optica(slug));
    } catch (reason) {
      this.optica.set(null);
      if (apiErrorStatus(reason) === 404) this.notFound.set(true);
      else this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected whatsapp(branch: PublicBranch, optica: string): string {
    return whatsappLink(branch.whatsapp ?? '', t('portal.optica.whatsappText', { optica }));
  }

  protected opticaWhatsapp(phone: string, optica: string): string {
    return whatsappLink(phone, t('portal.optica.whatsappText', { optica }));
  }
}
