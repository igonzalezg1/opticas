import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { AdminAuth } from '../../core/services/admin-auth';
import { Toasts } from '../../core/services/toast';
import { apiErrorBody, apiErrorCode, apiErrorMessage, firstName } from '../../core/utils/format';
import { isEmail } from '../../core/utils/admin';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { AuthShell } from '../../panel/login/auth-shell';

type Portal = 'portal' | 'panel';

const PORTAL_LINKS: Record<Portal, string> = {
  portal: '/cuenta/entrar',
  panel: '/panel/login',
};

/** Acceso del administrador de la plataforma. */
@Component({
  selector: 'app-admin-login',
  imports: [FormsModule, RouterLink, AuthShell, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-login.html',
})
export class AdminLoginPage {
  private readonly auth = inject(AdminAuth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly links = PORTAL_LINKS;

  readonly returnUrl = input<string>();

  protected readonly email = signal(this.auth.lastEmail ?? '');
  protected readonly password = signal('');
  protected readonly showPassword = signal(false);
  protected readonly remember = signal(true);
  protected readonly touched = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly wrongPortal = signal<Portal | null>(null);

  protected readonly cleanEmail = computed(() => this.email().trim().toLowerCase());
  protected readonly emailValid = computed(() => isEmail(this.cleanEmail()));

  protected async submit(): Promise<void> {
    this.touched.set(true);
    if (!this.emailValid() || !this.password() || this.loading()) return;

    this.loading.set(true);
    this.error.set('');
    this.wrongPortal.set(null);
    try {
      const user = await this.auth.login(this.cleanEmail(), this.password(), this.remember());
      this.toasts.success(t('admin.login.welcome', { name: firstName(user) }));
      const target = this.returnUrl();
      void this.router.navigateByUrl(
        target?.startsWith('/admin') && !target.startsWith('/admin/login') ? target : '/admin',
      );
    } catch (reason) {
      this.loading.set(false);
      if (apiErrorCode(reason) === 'WRONG_PORTAL') {
        const portal = apiErrorBody<{ portal?: string }>(reason)?.portal;
        this.wrongPortal.set(portal === 'portal' ? 'portal' : 'panel');
      }
      this.error.set(apiErrorMessage(reason));
    }
  }
}
