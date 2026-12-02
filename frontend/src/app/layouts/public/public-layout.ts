import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { t } from '../../core/i18n/i18n';
import { Auth } from '../../core/services/auth';
import { Icon } from '../../shared/components/icon/icon';
import { ThemeToggle } from '../../shared/components/theme-toggle/theme-toggle';
import { Logo } from '../../shared/components/logo/logo';
import { ZelunkoSeal } from '../../shared/components/zelunko-seal/zelunko-seal';

/** Portal público: buscar ópticas, ver lentes y apartar; con header y footer. */
@Component({
  selector: 'app-public-layout',
  imports: [RouterOutlet, RouterLink, Icon, Logo, ThemeToggle, ZelunkoSeal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './public-layout.html',
  host: {
    '(window:scroll)': 'scrolled.set(isScrolled())',
    '(document:keydown.escape)': 'mobileOpen.set(false)',
  },
})
export class PublicLayout {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);

  protected readonly links = [
    { path: '/opticas', label: 'nav.findOpticas' },
    { path: '/mis-apartados', label: 'nav.myReservations' },
    { path: '/para-opticas', label: 'nav.forOpticas' },
  ];
  protected readonly year = new Date().getFullYear();
  protected readonly t = t;

  protected readonly scrolled = signal(this.isScrolled());
  protected readonly mobileOpen = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** Las páginas que abren con héroe oscuro: ahí el header empieza transparente y en blanco. */
  protected readonly isHome = computed(() =>
    ['/', '/para-opticas'].includes(this.url().split(/[?#]/)[0]),
  );
  protected readonly overHero = computed(
    () => this.isHome() && !this.scrolled() && !this.mobileOpen(),
  );

  protected isScrolled(): boolean {
    return window.scrollY > 24;
  }
}
