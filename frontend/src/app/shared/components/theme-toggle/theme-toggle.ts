import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { Theme } from '../../../core/theme/theme';
import { Icon } from '../icon/icon';

/** Interruptor de modo claro/oscuro: el sol a la izquierda, la luna a la derecha. */
@Component({
  selector: 'app-theme-toggle',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <button
      type="button"
      role="switch"
      [attr.aria-checked]="dark()"
      [attr.aria-label]="t('common.darkMode')"
      [title]="t('common.darkMode')"
      class="relative flex h-7 w-[52px] cursor-pointer items-center rounded-full border transition-colors duration-200"
      [class]="onDark() ? 'border-white/25 bg-white/10' : 'border-line-strong bg-sunken'"
      (click)="theme.toggle()"
    >
      <span
        class="absolute top-[3px] left-[3px] flex size-5 items-center justify-center rounded-full bg-white text-[#33207a] shadow-sm transition-transform duration-200 ease-out"
        [class.translate-x-6]="dark()"
      >
        <app-icon [name]="dark() ? 'moon' : 'sun'" class="size-3.5" />
      </span>
    </button>
  `,
})
export class ThemeToggle {
  protected readonly theme = inject(Theme);

  /** Sobre fondos oscuros fijos (héroe de la landing). */
  readonly onDark = input(false);

  protected readonly t = t;
  protected readonly dark = computed(() => this.theme.mode() === 'dark');
}
