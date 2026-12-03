import { ChangeDetectionStrategy, Component } from '@angular/core';
import { environment } from '../../../environments/environment';
import { t } from '../../core/i18n/i18n';
import { es } from '../../i18n/es';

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
      <p class="mt-6 text-muted">{{ t('legal.terms.updated') }}</p>
      <p class="lead mt-4">{{ t('legal.terms.summary') }}</p>
      @for (section of sections; track section.title) {
        <section class="mt-12">
          <h2 class="h3">{{ section.title }}</h2>
          @for (paragraph of section.paragraphs; track $index) {
            <p class="mt-4 leading-[1.7]">{{ paragraph }}</p>
          }
          @if (section.items.length) {
            <ul class="mt-4 list-disc space-y-2 pl-6 leading-[1.7]">
              @for (item of section.items; track $index) {
                <li>{{ item }}</li>
              }
            </ul>
          }
          @if (section.closing) {
            <p class="mt-4 leading-[1.7]">{{ section.closing }}</p>
          }
        </section>
      }
    </article>
  `,
})
export class TermsPage {
  protected readonly t = t;
  protected readonly sections = es.legal.terms.sections.map((section, index) => {
    const key = `legal.terms.sections.${index}`;
    const text = (path: string) => t(`${key}.${path}`, environment.legal);
    return {
      title: text('title'),
      paragraphs: section.paragraphs.map((_, i) => text(`paragraphs.${i}`)),
      items: (section.items ?? []).map((_, i) => text(`items.${i}`)),
      closing: section.closing ? text('closing') : '',
    };
  });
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
