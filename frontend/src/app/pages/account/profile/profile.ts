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
import { PortalApi } from '../../../core/services/portal-api';
import { Toasts } from '../../../core/services/toast';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { normalizePhone } from '../../../core/utils/mexico';
import { safeCustomerReturnUrl } from '../../../core/utils/portal';
import { DeleteAccount } from '../../../shared/components/delete-account/delete-account';
import { ErrorNote } from '../../../shared/components/error-note/error-note';

@Component({
  selector: 'app-account-profile',
  imports: [FormsModule, RouterLink, DeleteAccount, ErrorNote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile.html',
})
export class AccountProfilePage implements OnInit {
  private readonly api = inject(PortalApi);
  private readonly auth = inject(CustomerAuth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;

  readonly returnUrl = input<string>();

  protected readonly user = this.auth.user;
  protected readonly name = signal('');
  protected readonly phone = signal('');
  protected readonly currentPassword = signal('');
  protected readonly newPassword = signal('');
  protected readonly detailsTouched = signal(false);
  protected readonly passwordTouched = signal(false);
  protected readonly savingDetails = signal(false);
  protected readonly savingPassword = signal(false);
  protected readonly detailsError = signal('');
  protected readonly passwordError = signal('');

  protected readonly nameValid = computed(() => this.name().trim().length >= 2);
  protected readonly phoneDigits = computed(() => normalizePhone(this.phone()));
  protected readonly newPasswordValid = computed(
    () => this.newPassword().length >= 8 && this.newPassword().length <= 72,
  );
  protected readonly changed = computed(
    () =>
      this.name().trim() !== (this.user()?.name ?? '') ||
      this.phoneDigits() !== (this.user()?.phone ?? null),
  );

  ngOnInit(): void {
    const user = this.user();
    this.name.set(user?.name ?? '');
    this.phone.set(user?.phone ?? '');
  }

  protected async saveDetails(): Promise<void> {
    this.detailsTouched.set(true);
    const phone = this.phoneDigits();
    if (!this.nameValid() || !phone || this.savingDetails()) return;
    this.savingDetails.set(true);
    this.detailsError.set('');
    try {
      const user = await this.api.updateAccount({ name: this.name().trim(), phone });
      this.auth.setUser(user);
      this.name.set(user.name);
      this.phone.set(user.phone ?? '');
      this.detailsTouched.set(false);
      this.toasts.success(t('customer.profile.saved'));
      if (this.returnUrl()) void this.router.navigateByUrl(safeCustomerReturnUrl(this.returnUrl()));
    } catch (reason) {
      this.detailsError.set(apiErrorMessage(reason));
    } finally {
      this.savingDetails.set(false);
    }
  }

  protected async changePassword(): Promise<void> {
    this.passwordTouched.set(true);
    if (!this.currentPassword() || !this.newPasswordValid() || this.savingPassword()) return;
    this.savingPassword.set(true);
    this.passwordError.set('');
    try {
      await this.api.updateAccount({
        currentPassword: this.currentPassword(),
        password: this.newPassword(),
      });
      const email = this.user()?.email;
      this.auth.clear();
      this.toasts.success(t('customer.profile.passwordChanged'));
      void this.router.navigate(['/cuenta/entrar'], {
        queryParams: { email },
      });
    } catch (reason) {
      this.savingPassword.set(false);
      this.passwordError.set(
        apiErrorCode(reason) === 'WRONG_PASSWORD'
          ? t('customer.profile.wrongPassword')
          : apiErrorMessage(reason),
      );
    }
  }

  protected readonly deleteAccount = (password: string) => this.auth.deleteAccount(password);

  protected accountDeleted(): void {
    this.auth.logout();
    this.toasts.info(t('account.delete.done'));
  }

  protected logout(): void {
    this.auth.logout();
    this.toasts.info(t('customer.profile.loggedOut'));
  }
}
