import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { t, tCount } from '../../core/i18n/i18n';
import { AdminAccount, AdminAccountChanges, AdminAccountStatus } from '../../core/models/admin';
import { UserRole } from '../../core/models/models';
import { AdminApi } from '../../core/services/admin-api';
import { Paged } from '../../core/services/paged';
import { Toasts } from '../../core/services/toast';
import { accountStatus, adminDate, debounce } from '../../core/utils/admin';
import { apiErrorMessage } from '../../core/utils/format';
import { formatPhone } from '../../core/utils/mexico';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';

const STATUS_FILTERS: ('all' | AdminAccountStatus)[] = ['all', 'active', 'pending', 'inactive'];
const ROLES: UserRole[] = ['owner', 'optometrist', 'seller', 'cashier', 'lab', 'admin'];

@Component({
  selector: 'app-admin-accounts',
  imports: [RouterLink, ErrorNote, Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-accounts.html',
})
export class AdminAccountsPage {
  private readonly api = inject(AdminApi);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly tCount = tCount;
  protected readonly adminDate = adminDate;
  protected readonly formatPhone = formatPhone;
  protected readonly accountStatus = accountStatus;
  protected readonly statusFilters = STATUS_FILTERS;
  protected readonly roles = ROLES;

  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  protected readonly opticaId = computed(() => Number(this.params()?.get('opticaId')) || undefined);
  protected readonly opticaName = computed(() => this.params()?.get('opticaName') ?? '');

  protected readonly list = new Paged<AdminAccount>();
  protected readonly search = signal('');
  protected readonly status = signal<'all' | AdminAccountStatus>('all');
  protected readonly role = signal<UserRole | ''>('');
  protected readonly selected = signal<AdminAccount | null>(null);
  protected readonly busy = signal(false);
  protected readonly sheetError = signal('');

  private readonly applySearch = debounce((value: string) => this.search.set(value.trim()), 300);

  constructor() {
    effect(() => {
      const initial = this.params()?.get('status');
      if (initial === 'active' || initial === 'pending' || initial === 'inactive') {
        this.status.set(initial);
      }
    });
    effect(() => {
      const q = this.search() || undefined;
      const status = this.status();
      const role = this.role() || undefined;
      const opticaId = this.opticaId();
      void this.list.load((page) =>
        this.api.accounts({
          q,
          role,
          opticaId,
          status: status === 'all' ? undefined : status,
          page,
          limit: 20,
        }),
      );
    });
  }

  protected onSearch(event: Event): void {
    this.applySearch((event.target as HTMLInputElement).value);
  }

  protected onRole(event: Event): void {
    this.role.set((event.target as HTMLSelectElement).value as UserRole | '');
  }

  protected open(account: AdminAccount): void {
    this.sheetError.set('');
    this.selected.set(account);
  }

  protected update(changes: AdminAccountChanges, done: string): void {
    void this.run(async (account) => {
      this.replace(await this.api.updateAccount(account.id, changes));
      return done;
    });
  }

  protected sendReset(): void {
    void this.run(async (account) => {
      const { sent } = await this.api.sendPasswordReset(account.id);
      return t(sent ? 'admin.accounts.done.resetSent' : 'admin.accounts.done.resetNotSent', {
        email: account.email,
      });
    });
  }

  protected signOut(): void {
    void this.run(async (account) => {
      await this.api.signOutAccount(account.id);
      return t('admin.accounts.done.signedOut');
    });
  }

  private async run(action: (account: AdminAccount) => Promise<string>): Promise<void> {
    const account = this.selected();
    if (!account || this.busy()) return;
    this.busy.set(true);
    this.sheetError.set('');
    try {
      this.toasts.success(await action(account));
    } catch (reason) {
      this.sheetError.set(apiErrorMessage(reason));
    } finally {
      this.busy.set(false);
    }
  }

  private replace(account: AdminAccount): void {
    this.selected.set(account);
    this.list.items.update((items) => items.map((row) => (row.id === account.id ? account : row)));
  }
}
