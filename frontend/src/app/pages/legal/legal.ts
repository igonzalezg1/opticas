import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { environment } from '../../../environments/environment';
import { t } from '../../core/i18n/i18n';
import { es } from '../../i18n/es';

@Component({
  selector: 'app-legal-document',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="container-z page-in max-w-[760px] pt-28 pb-20 lg:pt-36">
      <p class="eyebrow">{{ t('legal.eyebrow') }}</p>
      <h1 class="h1 mt-3">{{ t('legal.' + doc() + '.title') }}</h1>
      <p class="mt-6 text-muted">{{ t('legal.' + doc() + '.updated') }}</p>
      @for (section of sections(); track section.title) {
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
export class LegalDocument {
  readonly doc = input.required<'terms' | 'privacy' | 'patientNotice'>();
  protected readonly t = t;
  protected readonly sections = computed(() =>
    es.legal[this.doc()].sections.map((section, index) => {
      const key = `legal.${this.doc()}.sections.${index}`;
      const text = (path: string) => t(`${key}.${path}`, environment.legal);
      return {
        title: text('title'),
        paragraphs: section.paragraphs.map((_, i) => text(`paragraphs.${i}`)),
        items: (section.items ?? []).map((_, i) => text(`items.${i}`)),
        closing: section.closing ? text('closing') : '',
      };
    }),
  );
}

@Component({
  selector: 'app-terms',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LegalDocument],
  template: `<app-legal-document doc="terms" />`,
})
export class TermsPage {}

@Component({
  selector: 'app-privacy',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LegalDocument],
  template: `<app-legal-document doc="privacy" />`,
})
export class PrivacyPage {}

@Component({
  selector: 'app-patient-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LegalDocument],
  template: `<app-legal-document doc="patientNotice" />`,
})
export class PatientNoticePage {}
