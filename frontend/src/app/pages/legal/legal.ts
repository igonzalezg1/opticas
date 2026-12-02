import { ChangeDetectionStrategy, Component } from '@angular/core';
import { environment } from '../../../environments/environment';
import { t } from '../../core/i18n/i18n';

/**
 * Textos legales provisionales. Antes de abrir el servicio hay que redactarlos con un abogado:
 * Nítido trata datos de contacto de quien aparta y datos de salud visual de pacientes, que la LFPDPPP
 * considera sensibles y exigen consentimiento expreso.
 */
@Component({
  selector: 'app-terms',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="container-z page-in max-w-[760px] pt-28 pb-20 lg:pt-36">
      <p class="eyebrow">{{ t('legal.eyebrow') }}</p>
      <h1 class="h1 mt-3">{{ t('legal.terms.title') }}</h1>
      <p class="mt-6 text-muted">{{ t('legal.draft') }}</p>
      <p class="mt-4">{{ t('legal.terms.provider', legal) }}</p>
      <p class="mt-4">{{ t('legal.terms.about') }}</p>
    </article>
  `,
})
export class TermsPage {
  protected readonly legal = environment.legal;
  protected readonly t = t;
}

@Component({
  selector: 'app-privacy',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="container-z page-in max-w-[760px] pt-28 pb-20 lg:pt-36">
      <p class="eyebrow">{{ t('legal.eyebrow') }}</p>
      <h1 class="h1 mt-3">{{ t('legal.privacy.title') }}</h1>
      <p class="mt-6 text-muted">{{ t('legal.draft') }}</p>
      <p class="mt-4">{{ t('legal.privacy.body', legal) }}</p>
    </article>
  `,
})
export class PrivacyPage {
  protected readonly legal = environment.legal;
  protected readonly t = t;
}
