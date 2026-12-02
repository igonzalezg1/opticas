import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { Auth } from '../../core/services/auth';
import { sectionsFor } from '../../core/utils/sections';
import { Icon } from '../../shared/components/icon/icon';

/** «Más» en teléfono: las secciones que no caben en la barra inferior. */
@Component({
  selector: 'app-more',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-narrow">
      <h1 class="page-title">{{ t('nav.panel.more') }}</h1>
      @for (entry of groups(); track entry.group) {
        <p class="over-label mt-6 mb-2">{{ t('nav.panel.groups.' + entry.group) }}</p>
        <ul class="card divide-y divide-line overflow-hidden">
          @for (section of entry.sections; track section.path) {
            <li>
              <a
                [routerLink]="section.path"
                class="flex min-h-14 items-center gap-3 px-4 text-[16px] font-medium transition-colors hover:bg-surface"
              >
                <span class="icon-box"><app-icon [name]="section.icon" class="size-5" /></span>
                <span class="flex-1">{{ t('nav.panel.' + section.label) }}</span>
                <app-icon name="chevron-right" class="size-5 text-subtle" />
              </a>
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class MorePage {
  private readonly auth = inject(Auth);
  protected readonly t = t;

  protected readonly groups = computed(() => {
    const rest = sectionsFor(this.auth.user()?.role).filter((section) => !section.tab);
    return (['main', 'admin', 'optica'] as const)
      .map((group) => ({ group, sections: rest.filter((section) => section.group === group) }))
      .filter((entry) => entry.sections.length);
  });
}
