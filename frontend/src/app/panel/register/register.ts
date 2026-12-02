import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { RegisterMode, MexicoState } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { apiErrorMessage } from '../../core/utils/format';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Segmented } from '../../shared/components/segmented/segmented';
import { AuthShell, EMAIL } from '../login/auth-shell';

/**
 * Registro propio: abre un óptica nuevo (queda como administrador) o se une a una óptica
 * con el código que le pasa su administrador.
 */
@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink, AuthShell, ErrorNote, Icon, Segmented],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './register.html',
})
export class RegisterPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  protected readonly t = t;
  protected readonly modes = computed((): { value: RegisterMode; label: string }[] => [
    { value: 'create_optica', label: t('auth.register.modeCreate') },
    { value: 'join_optica', label: t('auth.register.modeJoin') },
  ]);

  protected readonly mode = signal<RegisterMode | null>('create_optica');
  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly opticaName = signal('');
  protected readonly opticaCode = signal('');
  protected readonly state = signal('');
  protected readonly city = signal('');
  protected readonly states = signal<MexicoState[]>([]);
  protected readonly accepted = signal(false);
  protected readonly touched = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected readonly joining = computed(() => this.mode() === 'join_optica');
  private readonly cleanEmail = computed(() => this.email().trim().toLowerCase());
  protected readonly valid = computed(() => ({
    name: this.name().trim().length >= 2,
    email: EMAIL.test(this.cleanEmail()),
    password: this.password().length >= 8 && this.password().length <= 72,
    optica: this.joining()
      ? this.opticaCode().replace(/[^0-9a-z]/gi, '').length >= 4
      : this.opticaName().trim().length >= 2,
    // Con estado y ciudad la gente puede encontrar la óptica en el portal desde el primer día.
    place: this.joining() || (!!this.state() && this.city().trim().length >= 2),
  }));

  constructor() {
    this.api
      .states()
      .then((states) => this.states.set(states))
      .catch(() => undefined);
  }

  protected async submit(): Promise<void> {
    this.touched.set(true);
    if (!Object.values(this.valid()).every(Boolean) || !this.accepted() || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const response = await this.api.register({
        mode: this.joining() ? 'join_optica' : 'create_optica',
        name: this.name().trim(),
        email: this.cleanEmail(),
        password: this.password(),
        acceptTerms: true,
        ...(this.joining()
          ? { opticaCode: this.opticaCode().trim() }
          : {
              opticaName: this.opticaName().trim(),
              state: this.state(),
              city: this.city().trim(),
            }),
      });
      void this.router.navigate(['/panel/verify-email'], {
        queryParams: {
          email: response.email,
          pendingApproval: response.pendingApproval ? 1 : null,
        },
      });
    } catch (reason) {
      this.loading.set(false);
      this.error.set(apiErrorMessage(reason));
    }
  }
}
