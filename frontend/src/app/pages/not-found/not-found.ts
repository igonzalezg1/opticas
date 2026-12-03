import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { Art } from '../../shared/components/art/art';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, Art],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="container-z page-in flex min-h-dvh flex-col items-start justify-center py-16">
      <app-art name="mascota" [eager]="true" class="mb-8 w-[180px] lg:w-[240px]" />
      <p class="eyebrow">{{ t('notFound.eyebrow') }}</p>
      <h1 class="h1 mt-3">{{ t('notFound.title') }}</h1>
      <p class="lead mt-4 max-w-[34rem]">{{ t('notFound.text') }}</p>
      <a routerLink="/" class="btn btn-primary mt-8">{{ t('notFound.back') }}</a>
    </section>
  `,
})
export class NotFoundPage {
  protected readonly t = t;
}
