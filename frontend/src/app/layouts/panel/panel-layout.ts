import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { Auth } from '../../core/services/auth';
import { Toasts } from '../../core/services/toast';
import { sectionsFor } from '../../core/utils/sections';
import { Avatar } from '../../shared/components/avatar/avatar';
import { InboxBell } from '../../shared/components/inbox-bell/inbox-bell';
import { Icon } from '../../shared/components/icon/icon';
import { Logo } from '../../shared/components/logo/logo';
import { ThemeToggle } from '../../shared/components/theme-toggle/theme-toggle';

/**
 * Armazón del sistema (`/panel`): las mismas secciones de la app. En escritorio van en una barra
 * lateral fija; en teléfono, las principales en la barra inferior y el resto en «Más».
 */
@Component({
  selector: 'app-panel-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Avatar, Icon, InboxBell, Logo, ThemeToggle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './panel-layout.html',
})
export class PanelLayout {
  protected readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;

  private readonly sections = computed(() => sectionsFor(this.auth.user()?.role));
  protected readonly groups = computed(() =>
    (['main', 'admin', 'optica'] as const)
      .map((group) => ({
        group,
        sections: this.sections().filter((section) => section.group === group),
      }))
      .filter((entry) => entry.sections.length),
  );
  protected readonly tabs = computed(() => this.sections().filter((section) => section.tab));

  protected readonly role = computed(() => {
    const user = this.auth.user();
    return user ? t(`nav.panel.roles.${user.role}`) : '';
  });

  protected logout(): void {
    this.auth.logout();
    this.toasts.info(t('nav.panel.loggedOut'));
  }
}
