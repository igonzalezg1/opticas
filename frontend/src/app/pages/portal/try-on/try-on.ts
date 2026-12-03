import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { t } from '../../../core/i18n/i18n';
import { tryOnFromParams } from '../../../core/utils/try-on';
import { TryOn } from '../../../shared/components/try-on/try-on';

/**
 * El probador solo, a partir de un enlace: lo abre la app dentro de su navegador y sirve para
 * que el personal vea el armazón puesto antes de publicarlo.
 */
@Component({
  selector: 'app-portal-try-on',
  imports: [RouterLink, TryOn],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="container-z pt-28 pb-24">
      @if (link(); as link) {
        <h1 class="h1">{{ link.name || t('portal.tryOn.title') }}</h1>
        <p class="mt-3 text-[17px] text-muted">{{ t('portal.product.tryOnHint') }}</p>
        <button type="button" class="btn btn-primary mt-6" (click)="open.set(true)">
          {{ t('portal.product.tryOn') }}
        </button>
        <app-try-on
          [open]="open()"
          [setup]="link.setup"
          [name]="link.name"
          (closed)="open.set(false)"
        />
      } @else {
        <h1 class="h1">{{ t('portal.tryOn.errors.invalidLink') }}</h1>
        <a routerLink="/lentes" class="btn btn-dark mt-6">{{ t('portal.product.backToCatalog') }}</a>
      }
    </div>
  `,
})
export class PortalTryOnPage {
  protected readonly t = t;
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  protected readonly link = computed(() => {
    const params = this.params();
    return params ? tryOnFromParams((key) => params.get(key)) : null;
  });
  protected readonly open = signal(true);
}
