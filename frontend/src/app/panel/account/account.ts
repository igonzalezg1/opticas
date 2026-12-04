import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { Optica } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { t } from '../../core/i18n/i18n';
import { Toasts } from '../../core/services/toast';
import { apiErrorMessage } from '../../core/utils/format';
import { Avatar } from '../../shared/components/avatar/avatar';
import { DeleteAccount } from '../../shared/components/delete-account/delete-account';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { ThemeToggle } from '../../shared/components/theme-toggle/theme-toggle';
import { ZelunkoSeal } from '../../shared/components/zelunko-seal/zelunko-seal';

/** "Más" de la app: la cuenta, la óptica (y su código para invitar) y cerrar sesión. */
@Component({
  selector: 'app-account',
  imports: [RouterLink, Avatar, DeleteAccount, ErrorNote, Icon, ThemeToggle, ZelunkoSeal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account.html',
})
export class AccountPage {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);

  protected readonly t = t;

  // La pantalla solo existe con sesión (authGuard).
  protected readonly user = computed(() => this.auth.user()!);
  protected readonly role = computed(() => t(`nav.panel.roles.${this.user().role}`));
  protected readonly isOwner = computed(() => this.user().role === 'owner');
  // Otro dueño puede existir; el API decide si la óptica se cierra y el aviso cubre el peor caso.
  protected readonly deleteWarning = computed(() =>
    t(this.isOwner() ? 'account.delete.ownerWarning' : 'account.delete.staffWarning'),
  );
  protected readonly deleteAccount = (password: string) => this.api.deleteAccount(password);

  protected readonly optica = signal<Optica | null>(null);
  protected readonly name = signal(this.user().name);
  protected readonly phone = signal(this.user().phone ?? '');
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly exporting = signal(false);

  protected readonly nameInvalid = computed(() => this.name().trim().length < 2);
  protected readonly changed = computed(
    () =>
      this.name().trim() !== this.user().name || this.phone().trim() !== (this.user().phone ?? ''),
  );

  constructor() {
    // Solo el administrador ve el código de su óptica.
    if (this.isOwner()) {
      this.api
        .optica()
        .then((optica) => this.optica.set(optica))
        .catch(() => undefined);
    }
  }

  protected async save(): Promise<void> {
    if (this.nameInvalid() || !this.changed() || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const updated = await this.api.updateProfile({
        name: this.name().trim(),
        phone: this.phone().trim() || null,
      });
      this.auth.setUser(updated);
      this.name.set(updated.name);
      this.phone.set(updated.phone ?? '');
      this.toasts.success(t('account.toast.saved'));
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }

  /** Hoja de compartir del sistema si existe; si no, el mensaje va al portapapeles. */
  protected async shareCode(info: Optica): Promise<void> {
    const text = t('account.joinCode.shareMessage', {
      optica: info.name,
      url: `${location.origin}/panel/register`,
      code: info.joinCode,
    });
    if (typeof navigator.share === 'function') {
      // Si la persona cierra la hoja no hay nada que avisar.
      await navigator.share({ text }).catch(() => undefined);
      return;
    }
    await this.copy(text, t('account.toast.invitationCopied'));
  }

  protected copyCode(info: Optica): Promise<void> {
    return this.copy(info.joinCode, t('account.toast.codeCopied'));
  }

  private async copy(text: string, done: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toasts.success(done);
    } catch {
      this.toasts.error(t('account.toast.copyFailed'));
    }
  }

  /** Pide el boleto y deja que el navegador baje el ZIP: es una descarga, no cambia de página. */
  protected async exportData(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      const { ticket } = await this.api.requestExport();
      location.assign(`${environment.apiUrl}/export/download?ticket=${encodeURIComponent(ticket)}`);
      this.toasts.success(t('account.export.started'));
    } catch (reason) {
      this.toasts.error(apiErrorMessage(reason));
    } finally {
      this.exporting.set(false);
    }
  }

  protected accountDeleted(): void {
    this.auth.logout();
    this.toasts.info(t('account.delete.done'));
  }

  protected logout(): void {
    this.auth.logout();
    this.toasts.info(t('account.toast.loggedOut'));
  }
}
