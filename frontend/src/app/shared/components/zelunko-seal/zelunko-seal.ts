import { ChangeDetectionStrategy, Component } from '@angular/core';
import { t } from '../../../core/i18n/i18n';

/**
 * Sello de respaldo de la marca madre: «Un producto de Zelunko».
 * Monocromo (`currentColor`), 13 px; el color lo hereda de donde se coloca.
 */
@Component({
  selector: 'app-zelunko-seal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <a
      href="https://zelunko.com"
      target="_blank"
      rel="noopener"
      class="inline-flex items-center gap-2 text-[13px] leading-none opacity-80 transition-opacity duration-150 ease-out hover:opacity-100"
      [attr.aria-label]="t('shared.zelunkoSeal.ariaLabel')"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="-2 -2 278 230"
        fill="currentColor"
        stroke="currentColor"
        stroke-width="3"
        stroke-linejoin="round"
        aria-hidden="true"
        class="h-4 w-auto shrink-0"
      >
        <path d="M52 2H248a26 26 0 0 1 24 38L172 154H116L202 56H4Z" />
        <path d="M222 224H26a26 26 0 0 1-24-38L102 72h56L72 170h198Z" opacity=".7" />
      </svg>
      <span>{{ t('shared.zelunkoSeal.before') }} <span class="font-semibold">Zelunko</span></span>
    </a>
  `,
})
export class ZelunkoSeal {
  protected readonly t = t;
}
