import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t } from '../../../core/i18n/i18n';

@Component({
  selector: 'app-portal-privacy-check',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <label class="flex min-h-11 cursor-pointer items-start gap-3 py-1">
      <input
        type="checkbox"
        class="mt-0.5 size-5 shrink-0 cursor-pointer accent-brand"
        [checked]="checked()"
        [attr.aria-invalid]="invalid() && !checked()"
        (change)="toggle($event)"
      />
      <span class="text-[15px] leading-snug">
        {{ t('portal.privacy.before') }}
        <a routerLink="/privacy" target="_blank" class="link">{{ t('portal.privacy.link') }}</a>{{
          t('portal.privacy.after', { optica: optica() })
        }}
      </span>
    </label>
    @if (invalid() && !checked()) {
      <p class="field-error" role="alert">{{ t('portal.privacy.required') }}</p>
    }
  `,
})
export class PortalPrivacyCheck {
  protected readonly t = t;

  readonly checked = model(false);
  readonly invalid = input(false);
  readonly optica = input('la óptica');

  protected toggle(event: Event): void {
    this.checked.set((event.target as HTMLInputElement).checked);
  }
}
