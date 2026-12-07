import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { t } from '../../core/i18n/i18n';
import { Auth } from '../../core/services/auth';
import { CustomerAuth } from '../../core/services/customer-auth';
import { firstName } from '../../core/utils/format';
import { InboxBell } from '../../shared/components/inbox-bell/inbox-bell';
import { Icon } from '../../shared/components/icon/icon';
import { ThemeToggle } from '../../shared/components/theme-toggle/theme-toggle';
import { Logo } from '../../shared/components/logo/logo';
import { ZelunkoSeal } from '../../shared/components/zelunko-seal/zelunko-seal';

/** Portal público: buscar ópticas, ver lentes y apartar; con header y footer. */
@Component({
  selector: 'app-public-layout',
  imports: [RouterOutlet, RouterLink, Icon, InboxBell, Logo, ThemeToggle, ZelunkoSeal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './public-layout.html',
  host: {
    '(window:scroll)': 'scrolled.set(isScrolled())',
    '(document:keydown.escape)': 'closeMenus()',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class PublicLayout {
  protected readonly auth = inject(Auth);
  protected readonly customer = inject(CustomerAuth);
  private readonly router = inject(Router);

  protected readonly links = [
    { path: '/opticas', label: 'nav.findOpticas' },
    { path: '/lentes', label: 'nav.browse' },
  ];
  protected readonly year = new Date().getFullYear();
  protected readonly t = t;

  protected readonly scrolled = signal(this.isScrolled());
  protected readonly mobileOpen = signal(false);
  protected readonly accountOpen = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  private readonly path = computed(() => this.url().split(/[?#]/)[0]);
  protected readonly isHome = computed(() => ['/', '/para-opticas'].includes(this.path()));
  private readonly forOpticas = computed(() => this.path() === '/para-opticas');
  protected readonly audienceSwitch = computed(() => {
    if (this.auth.isLoggedIn()) return { path: '/panel', label: 'nav.goToOptica' };
    return this.forOpticas()
      ? { path: '/', label: 'nav.forCustomers' }
      : { path: '/para-opticas', label: 'nav.forOpticas' };
  });
  protected readonly loginPath = computed(() =>
    this.forOpticas() ? '/panel/login' : '/cuenta/entrar',
  );
  protected readonly registerPath = computed(() =>
    this.forOpticas() ? '/panel/register' : '/cuenta/registro',
  );
  protected readonly overHero = computed(
    () => this.isHome() && !this.scrolled() && !this.mobileOpen(),
  );
  protected readonly displayName = computed(() => {
    const user = this.customer.user();
    return user ? firstName(user) : '';
  });

  constructor() {
    effect(() => {
      this.url();
      untracked(() => this.closeMenus());
    });
  }

  protected isScrolled(): boolean {
    return window.scrollY > 24;
  }

  protected closeMenus(): void {
    this.mobileOpen.set(false);
    this.accountOpen.set(false);
  }

  protected onDocumentClick(event: Event): void {
    if (!this.accountOpen()) return;
    const target = event.target as HTMLElement | null;
    if (!target?.closest('[data-account-menu]')) this.accountOpen.set(false);
  }

  protected logout(): void {
    this.closeMenus();
    this.customer.logout();
    void this.router.navigateByUrl('/');
  }
}
