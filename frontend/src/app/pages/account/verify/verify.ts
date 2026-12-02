import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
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
import { apiErrorCode, apiErrorMessage, firstName } from '../../../core/utils/format';
import { isValidCode, safeCustomerReturnUrl } from '../../../core/utils/portal';
import { ErrorNote } from '../../../shared/components/error-note/error-note';
import { AccountShell } from '../shell/account-shell';

const RESEND_SECONDS = 60;

@Component({
  selector: 'app-account-verify',
  imports: [FormsModule, RouterLink, AccountShell, ErrorNote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './verify.html',
})
export class AccountVerifyPage implements OnInit {
  private readonly auth = inject(CustomerAuth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;

  readonly email = input('');
  readonly returnUrl = input<string>();

  protected readonly code = signal('');
  protected readonly touched = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly wrongPortal = signal(false);
  protected readonly wait = signal(RESEND_SECONDS);

  protected readonly nonDigits = /\D/g;
  protected readonly codeValid = computed(() => isValidCode(this.code()));
  protected readonly returnParams = computed(() =>
    this.returnUrl() ? { returnUrl: safeCustomerReturnUrl(this.returnUrl()) } : {},
  );

  constructor() {
    const timer = setInterval(() => this.wait.update((value) => Math.max(0, value - 1)), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    if (!this.email()) void this.router.navigate(['/cuenta/entrar'], { replaceUrl: true });
  }

  protected onCode(value: string): void {
    this.code.set(value.replace(this.nonDigits, '').slice(0, 6));
    if (this.codeValid()) void this.verify();
  }

  protected async verify(): Promise<void> {
    this.touched.set(true);
    if (!this.codeValid() || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const response = await this.auth.verifyEmail(this.email(), this.code(), true);
      if ('user' in response) {
        this.toasts.success(t('customer.verify.welcome', { name: firstName(response.user) }));
        void this.router.navigateByUrl(safeCustomerReturnUrl(this.returnUrl()));
        return;
      }
      void this.router.navigate(['/cuenta/entrar'], {
        queryParams: { email: this.email(), ...this.returnParams() },
      });
    } catch (reason) {
      this.loading.set(false);
      this.code.set('');
      this.wrongPortal.set(apiErrorCode(reason) === 'WRONG_PORTAL');
      this.error.set(apiErrorMessage(reason));
    }
  }

  protected async resend(): Promise<void> {
    if (this.wait() > 0) return;
    this.wait.set(RESEND_SECONDS);
    this.error.set('');
    try {
      await this.auth.resendVerification(this.email());
      this.toasts.info(t('customer.verify.resent'));
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    }
  }
}
