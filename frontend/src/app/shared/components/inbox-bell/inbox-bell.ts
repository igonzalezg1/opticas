import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { t, tCount } from '../../../core/i18n/i18n';
import { UserNotification } from '../../../core/models/inbox';
import { SessionKind } from '../../../core/services/api-client';
import { Inbox } from '../../../core/services/inbox';
import {
  badgeLabel,
  elapsed,
  notificationIcon,
  notificationTarget,
} from '../../../core/utils/inbox';
import { ErrorNote } from '../error-note/error-note';
import { Icon } from '../icon/icon';

/**
 * Campanita de notificaciones de una sesión: desplegable en escritorio y hoja a pantalla
 * completa en teléfono.
 */
@Component({
  selector: 'app-inbox-bell',
  imports: [ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative inline-flex',
    '(document:keydown.escape)': 'onEscape()',
    '(document:click)': 'onDocumentClick($event)',
  },
  templateUrl: './inbox-bell.html',
})
export class InboxBell {
  private readonly inboxes = inject(Inbox);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly t = t;

  readonly kind = input.required<SessionKind>();
  readonly onDark = input(false);
  readonly panelClass = input('sm:top-full sm:right-0 sm:mt-2');

  protected readonly feed = computed(() => this.inboxes.feed(this.kind()));
  protected readonly open = signal(false);
  protected readonly now = signal(Date.now());
  protected readonly label = computed(() => badgeLabel(this.feed().unread()));
  protected readonly ariaLabel = computed(() =>
    this.feed().unread() > 0 ? tCount('inbox.bellUnread', this.feed().unread()) : t('inbox.bell'),
  );

  private readonly button = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.open()) this.feed().setPanelOpen(false);
    });
  }

  protected toggle(): void {
    this.setOpen(!this.open());
  }

  protected close(restoreFocus = true): void {
    this.setOpen(false);
    if (restoreFocus) this.button()?.nativeElement.focus();
  }

  private setOpen(open: boolean): void {
    if (open === this.open()) return;
    this.open.set(open);
    this.feed().setPanelOpen(open);
    if (open) {
      this.now.set(Date.now());
      queueMicrotask(() => this.panel()?.nativeElement.focus());
    }
  }

  protected onEscape(): void {
    if (this.open()) this.close();
  }

  protected onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close(false);
  }

  protected async select(item: UserNotification): Promise<void> {
    void this.feed().markRead(item);
    this.close(false);
    const target = notificationTarget(item, this.kind());
    await this.router.navigate([target.path], { queryParams: target.query });
  }

  protected icon(item: UserNotification): string {
    return notificationIcon(item);
  }

  protected ago(item: UserNotification): string {
    const { unit, value } = elapsed(item.createdAt, this.now());
    switch (unit) {
      case 'now':
        return t('inbox.elapsed.now');
      case 'minutes':
        return t('inbox.elapsed.minutes', { value });
      case 'hours':
        return tCount('inbox.elapsed.hours', value);
      case 'days':
        return tCount('inbox.elapsed.days', value);
      default:
        return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(
          new Date(item.createdAt),
        );
    }
  }
}
