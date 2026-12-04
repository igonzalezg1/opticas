import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { AdminAuth } from '../../core/services/admin-auth';
import { Toasts } from '../../core/services/toast';
import { InboxBell } from '../../shared/components/inbox-bell/inbox-bell';
import { Icon } from '../../shared/components/icon/icon';
import { Logo } from '../../shared/components/logo/logo';
import { ThemeToggle } from '../../shared/components/theme-toggle/theme-toggle';

interface AdminSection {
  path: string;
  label: string;
  icon: string;
  exact: boolean;
}

const SECTIONS: AdminSection[] = [
  { path: '/admin', label: 'summary', icon: 'chart-bar', exact: true },
  { path: '/admin/opticas', label: 'opticas', icon: 'building-storefront', exact: false },
  { path: '/admin/accounts', label: 'accounts', icon: 'user-group', exact: false },
  { path: '/admin/customers', label: 'customers', icon: 'users', exact: false },
  { path: '/admin/payments', label: 'payments', icon: 'banknotes', exact: false },
  { path: '/admin/billing', label: 'billing', icon: 'bolt', exact: false },
];

/** Armazón de la consola de la plataforma: barra lateral oscura, distinta a la del sistema de una óptica. */
@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, InboxBell, Logo, ThemeToggle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-layout.html',
})
export class AdminLayout {
  protected readonly auth = inject(AdminAuth);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly sections = SECTIONS;

  protected logout(): void {
    this.auth.logout();
    this.toasts.info(t('admin.nav.loggedOut'));
  }
}
