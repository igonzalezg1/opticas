import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { t } from '../../../core/i18n/i18n';
import { CustomerAuth } from '../../../core/services/customer-auth';
import { Toasts } from '../../../core/services/toast';
import { apiErrorMessage } from '../../../core/utils/format';
import { isValidCode, isValidEmail, safeCustomerReturnUrl } from '../../../core/utils/portal';
import { ErrorNote } from '../../../shared/components/error-note/error-note';
import { AccountShell } from '../shell/account-shell';

type Step = 'email' | 'code';

@Component({
  selector: 'app-account-forgot',
  imports: [FormsModule, RouterLink, AccountShell, ErrorNote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './forgot.html',
})
export class AccountForgotPage implements OnInit {
  private readonly auth = inject(CustomerAuth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;

  readonly initialEmail = input<string | undefined>(undefined, { alias: 'email' });
  readonly returnUrl = input<string>();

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
  protected readonly emailValid = computed(() => isValidEmail(this.cleanEmail()));
  protected readonly codeValid = computed(() => isValidCode(this.code()));
  protected readonly passwordValid = computed(
    () => this.password().length >= 8 && this.password().length <= 72,
  );
  protected readonly confirmValid = computed(() => this.confirm() === this.password());
  protected readonly returnParams = computed(() =>
    this.returnUrl() ? { returnUrl: safeCustomerReturnUrl(this.returnUrl()) } : {},
  );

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
      await this.auth.forgotPassword(this.cleanEmail());
      this.toasts.info(t('customer.forgot.sent'));
      this.goTo('code');
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.touched.set(true);
    if (!this.codeValid() || !this.passwordValid() || !this.confirmValid() || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      await this.auth.resetPassword(this.cleanEmail(), this.code(), this.password());
      this.toasts.success(t('customer.forgot.saved'));
      void this.router.navigate(['/cuenta/entrar'], {
        queryParams: { email: this.cleanEmail(), ...this.returnParams() },
      });
    } catch (reason) {
      this.loading.set(false);
      this.error.set(apiErrorMessage(reason));
    }
  }
}
