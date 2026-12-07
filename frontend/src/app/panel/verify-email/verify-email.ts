import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { Toasts } from '../../core/services/toast';
import { hasPendingPlan } from '../../core/utils/pending-plan';
import { apiErrorMessage, firstName } from '../../core/utils/format';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { AuthShell } from '../login/auth-shell';

/** Igual que la espera del API entre dos códigos. */
const RESEND_SECONDS = 60;

/**
 * Confirma el correo con el código de 6 dígitos. Si ya puede entrar, abre la sesión; si se unió a
 * una óptica, avisa que falta la aprobación del administrador.
 */
@Component({
  selector: 'app-verify-email',
  imports: [FormsModule, RouterLink, AuthShell, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './verify-email.html',
})
export class VerifyEmailPage {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;

  readonly email = input('');
  /** Se unió a una óptica: tras verificar falta que el administrador lo apruebe. */
  readonly pendingApproval = input<string>();

  protected readonly code = signal('');
  protected readonly touched = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly pending = signal(false);
  protected readonly wait = signal(RESEND_SECONDS);

  protected readonly nonDigits = /\D/g;
  protected readonly codeValid = computed(() => /^\d{6}$/.test(this.code()));

  constructor() {
    const timer = setInterval(() => this.wait.update((value) => Math.max(0, value - 1)), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    // Sin correo no hay qué confirmar (p. ej. se abrió la dirección a mano).
    if (!this.email()) void this.router.navigateByUrl('/panel/login');
  }

  protected async verify(): Promise<void> {
    this.touched.set(true);
    if (!this.codeValid() || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const response = await this.api.verifyEmail(this.email(), this.code(), true);
      if ('user' in response) {
        const user = this.auth.startSession(response, true);
        this.toasts.success(t('auth.verify.welcome', { name: firstName(user) }));
        void this.router.navigateByUrl(
          user.role === 'owner' && hasPendingPlan() ? '/panel/billing' : '/panel',
        );
        return;
      }
      this.loading.set(false);
      this.pending.set(true);
    } catch (reason) {
      this.loading.set(false);
      this.error.set(apiErrorMessage(reason));
    }
  }

  protected async resend(): Promise<void> {
    if (this.wait() > 0) return;
    this.wait.set(RESEND_SECONDS);
    try {
      await this.api.resendVerification(this.email());
      this.toasts.info(t('auth.verify.resent'));
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    }
  }
}
