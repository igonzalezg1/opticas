import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { t } from '../../../core/i18n/i18n';
import { CustomerAuth } from '../../../core/services/customer-auth';
import { apiErrorMessage, apiErrorStatus } from '../../../core/utils/format';
import { normalizePhone } from '../../../core/utils/mexico';
import { isValidEmail, safeCustomerReturnUrl } from '../../../core/utils/portal';
import { ErrorNote } from '../../../shared/components/error-note/error-note';
import { Icon } from '../../../shared/components/icon/icon';
import { AccountShell } from '../shell/account-shell';

@Component({
  selector: 'app-account-register',
  imports: [FormsModule, RouterLink, AccountShell, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './register.html',
})
export class AccountRegisterPage {
  private readonly auth = inject(CustomerAuth);
  private readonly router = inject(Router);
  protected readonly t = t;

  readonly returnUrl = input<string>();

  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly phone = signal('');
  protected readonly password = signal('');
  protected readonly showPassword = signal(false);
  protected readonly accepted = signal(false);
  protected readonly touched = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected readonly nameValid = computed(() => this.name().trim().length >= 2);
  protected readonly cleanEmail = computed(() => this.email().trim().toLowerCase());
  protected readonly emailValid = computed(() => isValidEmail(this.cleanEmail()));
  protected readonly phoneDigits = computed(() => normalizePhone(this.phone()));
  protected readonly passwordValid = computed(
    () => this.password().length >= 8 && this.password().length <= 72,
  );
  protected readonly safeReturn = computed(() => safeCustomerReturnUrl(this.returnUrl()));
  protected readonly returnParams = computed(() =>
    this.returnUrl() ? { returnUrl: this.safeReturn() } : {},
  );

  protected async submit(): Promise<void> {
    this.touched.set(true);
    const phone = this.phoneDigits();
    if (
      !this.nameValid() ||
      !this.emailValid() ||
      !phone ||
      !this.passwordValid() ||
      !this.accepted() ||
      this.loading()
    ) {
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      await this.auth.register({
        name: this.name().trim(),
        email: this.cleanEmail(),
        phone,
        password: this.password(),
        acceptTerms: true,
      });
      void this.router.navigate(['/cuenta/verificar'], {
        queryParams: { email: this.cleanEmail(), ...this.returnParams() },
      });
    } catch (reason) {
      this.loading.set(false);
      this.error.set(
        apiErrorStatus(reason) === 409
          ? t('customer.register.emailTaken')
          : apiErrorMessage(reason),
      );
    }
  }
}
