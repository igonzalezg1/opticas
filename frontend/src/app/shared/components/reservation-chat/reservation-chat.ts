import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { t } from '../../../core/i18n/i18n';
import { ChatMessageEvent, ChatReadEvent } from '../../../core/models/realtime';
import { liveRefresh } from '../../../core/services/live-refresh';
import { Inbox } from '../../../core/services/inbox';
import { Realtime } from '../../../core/services/realtime';
import { PortalApi } from '../../../core/services/portal-api';
import { ChatMessage } from '../../../core/models/portal';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import {
  CHAT_MAX_LENGTH,
  ChatDay,
  ChatEntry,
  groupByDay,
  isSendable,
  localDay,
  mergeMessages,
} from '../../../core/utils/reservation-chat';
import { Avatar } from '../avatar/avatar';
import { ErrorNote } from '../error-note/error-note';
import { Icon } from '../icon/icon';

const QUICK_REPLIES = ['held', 'ready', 'prescription', 'schedule'] as const;
const STICK_DISTANCE_PX = 96;

@Component({
  selector: 'app-reservation-chat',
  imports: [FormsModule, Avatar, ErrorNote, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-col' },
  templateUrl: './reservation-chat.html',
})
export class ReservationChat {
  private readonly portal = inject(PortalApi);
  private readonly realtime = inject(Realtime);
  private readonly inbox = inject(Inbox).feed('panel');
  protected readonly t = t;
  protected readonly maxLength = CHAT_MAX_LENGTH;
  protected readonly quickReplies = QUICK_REPLIES;

  readonly reservationId = input.required<number>();
  readonly customerName = input.required<string>();
  readonly timezone = input('America/Mexico_City');
  readonly canWrite = input(false);
  readonly closed = input(false);

  private readonly viewport = viewChild<ElementRef<HTMLElement>>('viewport');
  private readonly composer = viewChild<ElementRef<HTMLTextAreaElement>>('composer');

  protected readonly entries = signal<ChatEntry[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly sendError = signal('');
  protected readonly serverClosed = signal(false);
  protected readonly unseen = signal(false);
  protected readonly status = this.realtime.status('panel');
  protected draft = '';
  private readonly draftValue = signal('');
  protected readonly draftLength = computed(() => this.draftValue().trim().length);

  protected readonly days = computed<ChatDay[]>(() => groupByDay(this.entries(), this.timezone()));
  protected readonly isClosed = computed(() => this.closed() || this.serverClosed());
  protected readonly canSend = computed(() => isSendable(this.draftValue()));
  protected readonly lastOwnReadId = computed(() => {
    const own = this.entries().filter(
      (entry) => entry.sender === 'optica' && entry.delivery === 'sent',
    );
    return own.length ? own[own.length - 1].id : null;
  });

  private generation = 0;
  private syncing = false;
  private skippedEcho = false;
  private tempId = 0;

  constructor() {
    effect(() => {
      const id = this.reservationId();
      untracked(() => void this.start(id));
    });
    effect((onCleanup) => {
      onCleanup(this.inbox.watchChat(this.reservationId()));
    });
    liveRefresh('panel', [], () => this.sync());
    this.realtime
      .on('panel', 'chat.message')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => this.onMessage(event));
    this.realtime
      .on('panel', 'chat.read')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => this.onRead(event));
  }

  private async start(id: number): Promise<void> {
    const generation = ++this.generation;
    this.entries.set([]);
    this.loading.set(true);
    this.loadError.set('');
    this.sendError.set('');
    this.serverClosed.set(false);
    this.unseen.set(false);
    try {
      const messages = await this.portal.staffReservationMessages(id);
      if (generation !== this.generation) return;
      this.entries.set(mergeMessages([], messages));
      this.scrollToEnd();
    } catch (reason) {
      if (generation === this.generation) this.loadError.set(apiErrorMessage(reason));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  protected retryLoad(): void {
    void this.start(this.reservationId());
  }

  private async sync(): Promise<void> {
    if (this.loading() || this.loadError() || this.syncing) return;
    const generation = this.generation;
    this.syncing = true;
    try {
      const messages = await this.portal.staffReservationMessages(this.reservationId());
      if (generation !== this.generation) return;
      this.absorb(messages);
    } catch {
      // La siguiente reconexión o consulta lo reintenta.
    } finally {
      this.syncing = false;
    }
  }

  private absorb(messages: ChatMessage[]): void {
    const known = new Set(this.entries().map((entry) => entry.id));
    const arrived = messages.some((message) => !known.has(message.id));
    const stick = this.nearEnd();
    this.entries.update((current) => mergeMessages(current, messages));
    if (!arrived) return;
    if (stick) this.scrollToEnd();
    else this.unseen.set(true);
  }

  private onMessage(event: ChatMessageEvent): void {
    if (event.reservationId !== this.reservationId() || this.loading()) return;
    if (this.entries().some((entry) => entry.id === event.message.id)) return;
    if (
      event.message.sender === 'optica' &&
      this.entries().some((entry) => entry.delivery === 'sending')
    ) {
      this.skippedEcho = true;
      return;
    }
    this.absorb([event.message]);
    if (event.message.sender === 'customer' && !document.hidden)
      void this.markSeen(event.message.id);
  }

  private async markSeen(lastId: number): Promise<void> {
    try {
      await this.portal.staffReservationMessages(this.reservationId(), lastId);
    } catch {
      // Quedan por leer hasta la próxima vez que se abra.
    }
  }

  private onRead(event: ChatReadEvent): void {
    if (event.reservationId !== this.reservationId() || event.reader !== 'customer') return;
    const readAt = new Date().toISOString();
    this.entries.update((entries) =>
      entries.map((entry) =>
        entry.sender === 'optica' &&
        entry.delivery === 'sent' &&
        entry.id <= event.upToId &&
        !entry.readAt
          ? { ...entry, readAt }
          : entry,
      ),
    );
  }

  protected onInput(): void {
    this.draftValue.set(this.draft);
    this.sendError.set('');
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    void this.send();
  }

  protected useQuickReply(key: string): void {
    const text = t(`reservations.chat.quick.${key}.text`);
    this.draft = this.draft.trim() ? `${this.draft.trim()} ${text}` : text;
    this.onInput();
    queueMicrotask(() => this.composer()?.nativeElement.focus());
  }

  protected async send(): Promise<void> {
    const body = this.draft.trim();
    if (!this.canWrite() || this.isClosed() || !isSendable(body)) return;
    this.draft = '';
    this.onInput();
    await this.deliver(body);
  }

  protected async retrySend(entry: ChatEntry): Promise<void> {
    this.entries.update((items) => items.filter((item) => item.id !== entry.id));
    await this.deliver(entry.body);
  }

  protected discard(entry: ChatEntry): void {
    this.entries.update((items) => items.filter((item) => item.id !== entry.id));
  }

  private async deliver(body: string): Promise<void> {
    const generation = this.generation;
    const temp: ChatEntry = {
      id: --this.tempId,
      sender: 'optica',
      senderName: t('reservations.chat.you'),
      body,
      readAt: null,
      createdAt: new Date().toISOString(),
      delivery: 'sending',
    };
    this.entries.update((items) => [...items, temp]);
    this.scrollToEnd();
    try {
      const sent = await this.portal.sendStaffReservationMessage(this.reservationId(), body);
      if (generation !== this.generation) return;
      this.entries.update((items) =>
        mergeMessages(
          items.filter((item) => item.id !== temp.id),
          [sent],
        ),
      );
      this.scrollToEnd();
      if (this.skippedEcho) {
        this.skippedEcho = false;
        void this.sync();
      }
    } catch (reason) {
      if (generation !== this.generation) return;
      if (apiErrorCode(reason) === 'CHAT_CLOSED') {
        this.serverClosed.set(true);
        this.entries.update((items) => items.filter((item) => item.id !== temp.id));
        if (!this.draft) {
          this.draft = body;
          this.onInput();
        }
        return;
      }
      this.sendError.set(apiErrorMessage(reason));
      this.entries.update((items) =>
        items.map((item) => (item.id === temp.id ? { ...item, delivery: 'failed' } : item)),
      );
    }
  }

  protected dayLabel(day: ChatDay): string {
    const today = localDay(new Date().toISOString(), this.timezone());
    const yesterday = localDay(new Date(Date.now() - 86_400_000).toISOString(), this.timezone());
    if (day.key === today) return t('reservations.chat.today');
    if (day.key === yesterday) return t('reservations.chat.yesterday');
    return this.format(day.startsAt, { weekday: 'long', day: 'numeric', month: 'long' });
  }

  protected clock(iso: string): string {
    return this.format(iso, { hour: 'numeric', minute: '2-digit' });
  }

  private format(iso: string, options: Intl.DateTimeFormatOptions): string {
    try {
      return new Intl.DateTimeFormat('es-MX', { ...options, timeZone: this.timezone() }).format(
        new Date(iso),
      );
    } catch {
      return new Intl.DateTimeFormat('es-MX', options).format(new Date(iso));
    }
  }

  protected startsGroup(entries: ChatEntry[], index: number): boolean {
    const entry = entries[index];
    const before = entries[index - 1];
    return !before || before.sender !== entry.sender || before.senderName !== entry.senderName;
  }

  private nearEnd(): boolean {
    const element = this.viewport()?.nativeElement;
    if (!element) return true;
    return element.scrollHeight - element.scrollTop - element.clientHeight < STICK_DISTANCE_PX;
  }

  protected onScroll(): void {
    if (this.unseen() && this.nearEnd()) this.unseen.set(false);
  }

  protected scrollToEnd(): void {
    this.unseen.set(false);
    requestAnimationFrame(() => {
      const element = this.viewport()?.nativeElement;
      if (element) element.scrollTop = element.scrollHeight;
    });
  }
}
