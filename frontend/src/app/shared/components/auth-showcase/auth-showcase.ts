import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t } from '../../../core/i18n/i18n';
import { Art, ArtName } from '../art/art';
import { Icon } from '../icon/icon';
import { Logo } from '../logo/logo';
import { ZelunkoSeal } from '../zelunko-seal/zelunko-seal';

/** Panel de marca que acompaña a las pantallas de acceso y registro en escritorio. */
@Component({
  selector: 'app-auth-showcase',
  imports: [RouterLink, Art, Icon, Logo, ZelunkoSeal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      class="relative isolate flex h-full min-h-[38rem] flex-col overflow-hidden rounded-3xl bg-gradient-to-b from-brand-strong to-brand p-10 text-white xl:p-12"
    >
      <a routerLink="/" class="self-start" [attr.aria-label]="t('common.goHome')">
        <app-logo [onDark]="true" />
      </a>

      <div class="relative my-6 min-h-28 flex-1">
        <app-art
          [name]="piece()"
          [eager]="true"
          class="hero-piece absolute inset-0"
          imgClass="size-full max-h-[320px] object-contain object-left-bottom"
        />
      </div>

      <div>
        <p class="eyebrow text-accent">{{ eyebrow() }}</p>
        <h2
          class="mt-4 max-w-[26rem] text-[40px] leading-[1.08] font-extrabold tracking-[-0.03em] xl:text-[48px]"
        >
          {{ title() }}
        </h2>
        @if (text()) {
          <p class="mt-5 max-w-sm text-[17px] leading-relaxed text-white/70">{{ text() }}</p>
        }
        <ul class="mt-8 space-y-3 text-[15px] text-white/85">
          @for (point of points(); track point) {
            <li class="flex items-center gap-3">
              <app-icon name="check-circle" class="size-5 shrink-0 text-accent" />
              {{ point }}
            </li>
          }
        </ul>
      </div>

      <app-zelunko-seal class="mt-10 text-white" />
    </div>
  `,
})
export class AuthShowcase {
  readonly eyebrow = input('Nítido');
  readonly title = input.required<string>();
  readonly text = input('');
  readonly points = input<string[]>([]);
  readonly piece = input<ArtName>('mascota-3d');

  protected readonly t = t;
}
