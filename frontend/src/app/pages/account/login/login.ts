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
import { apiErrorCode, apiErrorMessage, firstName } from '../../../core/utils/format';
import { isValidEmail, safeCustomerReturnUrl } from '../../../core/utils/portal';
import { ErrorNote } from '../../../shared/components/error-note/error-note';
import { Icon } from '../../../shared/components/icon/icon';
import { AccountShell } from '../shell/account-shell';

@Component({
  selector: 'app-account-login',
  imports: [FormsModule, RouterLink, AccountShell, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.html',
})
export class AccountLoginPage implements OnInit {
  private readonly auth = inject(CustomerAuth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;

  readonly returnUrl = input<string>();
  readonly returnedEmail = input<string | undefined>(undefined, { alias: 'email' });

  protected readonly email = signal(this.auth.lastEmail ?? '');
  protected readonly password = signal('');
  protected readonly showPassword = signal(false);
  protected readonly remember = signal(true);
  protected readonly touched = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly wrongPortal = signal(false);

  protected readonly cleanEmail = computed(() => this.email().trim().toLowerCase());
  protected readonly emailValid = computed(() => isValidEmail(this.cleanEmail()));
  protected readonly returnParams = computed(() =>
    this.returnUrl() ? { returnUrl: safeCustomerReturnUrl(this.returnUrl()) } : {},
  );

  ngOnInit(): void {
    const returned = this.returnedEmail();
    if (returned) this.email.set(returned);
  }

  protected async submit(): Promise<void> {
    this.touched.set(true);
    if (!this.emailValid() || !this.password() || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.wrongPortal.set(false);
    try {
      const user = await this.auth.login(this.cleanEmail(), this.password(), this.remember());
      this.toasts.success(t('customer.login.welcomeBack', { name: firstName(user) }));
      void this.router.navigateByUrl(safeCustomerReturnUrl(this.returnUrl()));
    } catch (reason) {
      this.loading.set(false);
      const code = apiErrorCode(reason);
      if (code === 'EMAIL_NOT_VERIFIED') {
        void this.router.navigate(['/cuenta/verificar'], {
          queryParams: { email: this.cleanEmail(), ...this.returnParams() },
        });
        return;
      }
      if (code === 'WRONG_PORTAL') {
        this.wrongPortal.set(true);
        return;
      }
      this.error.set(apiErrorMessage(reason));
    }
  }
}
