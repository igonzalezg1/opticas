import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { Api } from '../../core/services/api';
import { Toasts } from '../../core/services/toast';
import { apiErrorMessage } from '../../core/utils/format';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { AuthShell, EMAIL } from '../login/auth-shell';

type Step = 'email' | 'code';

/**
 * Recuperar la contraseña o activar una cuenta nueva: las dos usan el código de 6 dígitos que
 * llega por correo.
 */
@Component({
  selector: 'app-forgot-password',
  imports: [FormsModule, AuthShell, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './forgot-password.html',
})
export class ForgotPasswordPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;

  /** Correo que ya se había escrito en el acceso. */
  readonly initialEmail = input<string | undefined>(undefined, { alias: 'email' });

  protected readonly step = signal<Step>('email');
  protected readonly email = signal('');
  protected readonly code = signal('');
  protected readonly password = signal('');
  protected readonly confirm = signal('');
  protected readonly touched = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected readonly nonDigits = /\D/g;
  protected readonly cleanEmail = computed(() => this.email().trim().toLowerCase());
  protected readonly emailValid = computed(() => EMAIL.test(this.cleanEmail()));
  protected readonly codeValid = computed(() => /^\d{6}$/.test(this.code()));
  protected readonly passwordValid = computed(
    () => this.password().length >= 8 && this.password().length <= 72,
  );
  protected readonly confirmValid = computed(() => this.confirm() === this.password());

  ngOnInit(): void {
    this.email.set(this.initialEmail() ?? '');
  }

  protected goTo(next: Step): void {
    this.step.set(next);
    this.touched.set(false);
    this.error.set('');
  }

  protected haveCode(): void {
    this.touched.set(true);
    if (this.emailValid()) this.goTo('code');
  }

  protected async sendCode(): Promise<void> {
    this.touched.set(true);
    if (!this.emailValid() || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      await this.api.forgotPassword(this.cleanEmail());
      this.toasts.info(t('auth.forgot.sent'));
      this.goTo('code');
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.touched.set(true);
    if (
      !this.emailValid() ||
      !this.codeValid() ||
      !this.passwordValid() ||
      !this.confirmValid() ||
      this.loading()
    ) {
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      await this.api.resetPassword(this.cleanEmail(), this.code(), this.password());
      this.toasts.success(t('auth.forgot.saved'));
      void this.router.navigate(['/panel/login'], { queryParams: { email: this.cleanEmail() } });
    } catch (reason) {
      this.loading.set(false);
      this.error.set(apiErrorMessage(reason));
    }
  }
}
