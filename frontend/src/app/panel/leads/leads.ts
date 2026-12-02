import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { LeadStatus, LeadView } from '../../core/models/portal';
import { Auth } from '../../core/services/auth';
import { liveRefresh } from '../../core/services/live-refresh';
import { Paged } from '../../core/services/paged';
import { PortalApi } from '../../core/services/portal-api';
import { Toasts } from '../../core/services/toast';
import { apiErrorMessage } from '../../core/utils/format';
import { formatPhone, whatsappLink } from '../../core/utils/mexico';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Segmented, SegmentedOption } from '../../shared/components/segmented/segmented';

type Tab = LeadStatus | 'all';

@Component({
  selector: 'app-leads',
  imports: [RouterLink, ErrorNote, Icon, Segmented],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './leads.html',
})
export class LeadsPage {
  private readonly portal = inject(PortalApi);
  private readonly auth = inject(Auth);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;
  protected readonly formatPhone = formatPhone;

  protected readonly canWrite = computed(() =>
    ['owner', 'seller'].includes(this.auth.user()?.role ?? ''),
  );
  protected readonly tab = signal<Tab | null>('new');
  protected readonly list = new Paged<LeadView>();
  protected readonly busyId = signal<number | null>(null);
  protected readonly tabs: SegmentedOption<Tab>[] = [
    { value: 'new', label: t('reservations.leads.tabs.new') },
    { value: 'contacted', label: t('reservations.leads.tabs.contacted') },
    { value: 'closed', label: t('reservations.leads.tabs.closed') },
    { value: 'all', label: t('reservations.leads.tabs.all') },
  ];

  constructor() {
    effect(() => {
      const tab = this.tab();
      const status = tab && tab !== 'all' ? tab : undefined;
      this.list.load((page) => this.portal.leads({ status, page, limit: 20 }));
    });
    liveRefresh('panel', ['lead.created'], () => this.list.refreshAll());
  }

  protected whatsapp(lead: LeadView): string {
    const optica = this.auth.user()?.optica?.name ?? '';
    return whatsappLink(
      lead.phone,
      t('reservations.leads.whatsappText', { name: lead.name, optica }),
    );
  }

  protected async setStatus(lead: LeadView, status: LeadStatus): Promise<void> {
    if (this.busyId() !== null) return;
    this.busyId.set(lead.id);
    try {
      const updated = await this.portal.updateLead(lead.id, status);
      const hide = this.tab() !== 'all' && this.tab() !== updated.status;
      this.list.items.update((items) =>
        hide
          ? items.filter((item) => item.id !== lead.id)
          : items.map((item) => (item.id === lead.id ? updated : item)),
      );
      this.toasts.success(t('reservations.leads.updated'));
    } catch (reason) {
      this.toasts.error(apiErrorMessage(reason));
    } finally {
      this.busyId.set(null);
    }
  }
}
