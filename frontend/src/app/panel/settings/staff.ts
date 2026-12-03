import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../core/i18n/i18n';
import { Branch, Optica, OPTICA_ROLES, StaffMember, UserRole } from '../../core/models/models';
import { Api } from '../../core/services/api';
import { Auth } from '../../core/services/auth';
import { Toasts } from '../../core/services/toast';
import { apiErrorMessage } from '../../core/utils/format';
import { Avatar } from '../../shared/components/avatar/avatar';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';

const emptyForm = () => ({
  name: '',
  email: '',
  role: 'seller' as UserRole,
  branchId: null as number | null,
  commissionRate: 0,
});

/** Quién trabaja en la óptica: altas, puestos, sucursal, comisión y solicitudes por aprobar. */
@Component({
  selector: 'app-staff',
  imports: [FormsModule, Avatar, ErrorNote, Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './staff.html',
})
export class StaffPage {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly roles = OPTICA_ROLES;

  protected readonly staff = signal<StaffMember[]>([]);
  protected readonly branches = signal<Branch[]>([]);
  protected readonly activeBranches = computed(() =>
    this.branches().filter((branch) => branch.active),
  );
  protected readonly optica = signal<Optica | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly formError = signal('');
  protected readonly saving = signal(false);
  /** `null` = cerrado; `0` = persona nueva; otro = la que se edita. */
  protected readonly editingId = signal<number | null>(null);
  protected form = emptyForm();

  protected readonly myId = computed(() => this.auth.user()?.id);
  protected readonly pending = computed(() => this.staff().filter((member) => !member.approved));
  protected readonly members = computed(() => this.staff().filter((member) => member.approved));

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [staff, branches, optica] = await Promise.all([
        this.api.staff(),
        this.api.branches(),
        this.api.optica(),
      ]);
      this.staff.set(staff);
      this.branches.set(branches);
      this.optica.set(optica);
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  protected branchName(id: number | null): string {
    return id
      ? (this.branches().find((branch) => branch.id === id)?.name ?? '')
      : t('settings.staff.allBranches');
  }

  protected needsBranch(): boolean {
    return this.form.role !== 'owner';
  }

  protected canSave(): boolean {
    const creating = this.editingId() === 0;
    return (
      !this.saving() &&
      this.form.name.trim().length >= 2 &&
      (!creating || !!this.form.email.trim()) &&
      (!this.needsBranch() || !!this.form.branchId)
    );
  }

  protected open(member?: StaffMember): void {
    this.formError.set('');
    this.form = member
      ? {
          name: member.name,
          email: member.email,
          role: member.role,
          branchId: member.branchId,
          commissionRate: member.commissionRate,
        }
      : emptyForm();
    this.editingId.set(member?.id ?? 0);
  }

  protected async save(): Promise<void> {
    const id = this.editingId();
    if (id === null || this.saving()) return;
    this.saving.set(true);
    this.formError.set('');
    const changes = {
      name: this.form.name.trim(),
      branchId:
        this.form.role !== 'owner' && this.form.branchId ? Number(this.form.branchId) : null,
      commissionRate: Number(this.form.commissionRate) || 0,
    };
    try {
      if (id === 0) {
        const created = await this.api.createStaff({
          ...changes,
          email: this.form.email.trim(),
          role: this.form.role,
        });
        if (changes.commissionRate) {
          await this.api.updateStaff(created.id, { commissionRate: changes.commissionRate });
        }
        this.toasts.success(t('settings.staff.created'));
      } else {
        // El API no deja que alguien cambie su propio puesto.
        await this.api.updateStaff(
          id,
          id === this.myId() ? changes : { ...changes, role: this.form.role },
        );
        this.toasts.success(t('settings.staff.saved'));
      }
      this.staff.set(await this.api.staff());
      this.editingId.set(null);
    } catch (reason) {
      this.formError.set(apiErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }

  protected run(action: () => Promise<unknown>, done: string): Promise<void> {
    this.error.set('');
    return action()
      .then(async () => {
        this.staff.set(await this.api.staff());
        this.toasts.success(done);
      })
      .catch((reason: unknown) => this.error.set(apiErrorMessage(reason)));
  }

  protected approve(member: StaffMember): Promise<void> {
    return this.run(() => this.api.approveStaff(member.id), t('settings.staff.approved'));
  }

  protected reject(member: StaffMember): Promise<void> {
    return this.run(() => this.api.rejectStaff(member.id), t('settings.staff.rejected'));
  }

  protected toggle(member: StaffMember): Promise<void> {
    return this.run(
      () => this.api.updateStaff(member.id, { active: !member.active }),
      t('settings.staff.saved'),
    );
  }

  protected async invite(member: StaffMember): Promise<void> {
    this.error.set('');
    try {
      const { inviteSent } = await this.api.inviteStaff(member.id);
      this.toasts.info(t(inviteSent ? 'settings.staff.inviteSent' : 'settings.staff.inviteWait'));
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    }
  }

  protected async copyCode(code: string): Promise<void> {
    await navigator.clipboard.writeText(code).catch(() => undefined);
    this.toasts.success(t('settings.staff.joinCode.copied'));
  }

  protected async regenerateCode(): Promise<void> {
    try {
      this.optica.set(await this.api.regenerateJoinCode());
      this.toasts.success(t('settings.staff.joinCode.regenerated'));
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    }
  }
}
