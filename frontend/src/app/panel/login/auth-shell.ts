import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { ArtName } from '../../shared/components/art/art';
import { AuthShowcase } from '../../shared/components/auth-showcase/auth-showcase';
import { Icon } from '../../shared/components/icon/icon';
import { ThemeToggle } from '../../shared/components/theme-toggle/theme-toggle';
import { Logo } from '../../shared/components/logo/logo';
import { ZelunkoSeal } from '../../shared/components/zelunko-seal/zelunko-seal';

/** Correo con forma válida; el API hace la validación de verdad. */
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Armazón de las pantallas sin sesión (acceso, registro, verificación y recuperación): en
 * escritorio el panel de marca a la izquierda y el formulario a la derecha; en teléfono solo el
 * formulario con el logo arriba. Con `back` muestra la flecha para regresar al acceso.
 */
@Component({
  selector: 'app-auth-shell',
  imports: [RouterLink, AuthShowcase, Icon, Logo, ThemeToggle, ZelunkoSeal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="min-h-dvh bg-surface">
      <div class="container-z grid min-h-dvh items-stretch gap-8 py-6 lg:grid-cols-2 lg:py-8">
        <app-auth-showcase
          class="hidden lg:block"
          [eyebrow]="eyebrow()"
          [title]="title()"
          [text]="text()"
          [points]="points()"
          [piece]="piece()"
        />
        <main class="flex flex-col items-center justify-center">
          <a routerLink="/" class="mb-6 lg:hidden" [attr.aria-label]="t('common.goHome')">
            <app-logo />
          </a>
          <div class="card page-in relative w-full max-w-[460px] p-6 sm:p-10">
            <div class="absolute top-3 right-3 flex items-center gap-1 sm:top-5 sm:right-5">
              <app-theme-toggle />
            </div>
            @if (back()) {
              <a
                routerLink="/panel/login"
                class="icon-btn -mt-2 mb-3 -ml-2"
                [attr.aria-label]="t('auth.shell.backToLogin')"
              >
                <app-icon name="arrow-left" class="size-5" />
              </a>
            }
            <ng-content />
          </div>
          <div class="mt-6 text-muted lg:hidden"><app-zelunko-seal /></div>
        </main>
      </div>
    </div>
  `,
})
export class AuthShell {
  readonly eyebrow = input('Nítido');
  readonly title = input.required<string>();
  readonly text = input('');
  readonly points = input<string[]>([]);
  readonly back = input(false);
  readonly piece = input<ArtName>('mascota-3d');

  protected readonly t = t;
}
