import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { Auth } from '../../core/services/auth';
import { Toasts } from '../../core/services/toast';
import {
  apiErrorBody,
  apiErrorCode,
  apiErrorMessage,
  firstName,
  safeReturnUrl,
} from '../../core/utils/format';
import { hasPendingPlan } from '../../core/utils/pending-plan';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { AuthShell, EMAIL } from './auth-shell';

/** Acceso del personal de la óptica: sin sesión no hay nada más del sistema. */
@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, AuthShell, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.html',
})
export class LoginPage {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;

  /** A dónde ir tras entrar (lo pone el guard). */
  readonly returnUrl = input<string>();
  /** Lo regresan la recuperación y la verificación para llenar el campo. */
  readonly returnedEmail = input<string | undefined>(undefined, { alias: 'email' });

  // Si la última vez marcó "Recuérdame", su correo ya viene escrito.
  protected readonly email = signal(this.auth.lastEmail ?? '');
  protected readonly password = signal('');
  protected readonly showPassword = signal(false);
  protected readonly remember = signal(true);
  protected readonly touched = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly wrongPortal = signal<'portal' | 'admin' | null>(null);

  protected readonly cleanEmail = computed(() => this.email().trim().toLowerCase());
  protected readonly emailValid = computed(() => EMAIL.test(this.cleanEmail()));

  ngOnInit(): void {
    const returned = this.returnedEmail();
    if (returned) this.email.set(returned);
  }

  protected async submit(): Promise<void> {
    this.touched.set(true);
    if (!this.emailValid() || !this.password() || this.loading()) return;

    this.loading.set(true);
    this.error.set('');
    this.wrongPortal.set(null);
    try {
      const user = await this.auth.login(this.cleanEmail(), this.password(), this.remember());
      this.toasts.success(t('auth.login.welcomeBack', { name: firstName(user) }));
      const planUrl = user.role === 'owner' && hasPendingPlan() ? '/panel/billing' : undefined;
      void this.router.navigateByUrl(safeReturnUrl(this.returnUrl() ?? planUrl));
    } catch (reason) {
      this.loading.set(false);
      // Contraseña correcta pero falta confirmar el correo: el API ya mandó un código.
      if (apiErrorCode(reason) === 'EMAIL_NOT_VERIFIED') {
        void this.router.navigate(['/panel/verify-email'], {
          queryParams: { email: this.cleanEmail() },
        });
        return;
      }
      if (apiErrorCode(reason) === 'WRONG_PORTAL') {
        const portal = apiErrorBody<{ portal?: string }>(reason)?.portal;
        this.wrongPortal.set(portal === 'admin' ? 'admin' : 'portal');
      }
      this.error.set(apiErrorMessage(reason));
    }
  }
}
