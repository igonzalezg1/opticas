import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { t } from '../../../core/i18n/i18n';
import { ChatMessage, PublicReservation } from '../../../core/models/portal';
import { ChatMessageEvent, ChatReadEvent } from '../../../core/models/realtime';
import { liveRefresh } from '../../../core/services/live-refresh';
import { Inbox } from '../../../core/services/inbox';
import { Realtime } from '../../../core/services/realtime';
import { PortalApi } from '../../../core/services/portal-api';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { mergeMessages, messageTime } from '../../../core/utils/portal';
import { ErrorNote } from '../error-note/error-note';
import { Modal } from '../modal/modal';

const MAX_LENGTH = 1000;

interface ChatItem extends ChatMessage {
  state: 'sent' | 'sending' | 'failed';
}

/** Conversación con la óptica sobre un apartado; los mensajes llegan por tiempo real. */
@Component({
  selector: 'app-portal-chat',
  imports: [FormsModule, ErrorNote, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './portal-chat.html',
})
export class PortalChat {
  private readonly api = inject(PortalApi);
  private readonly realtime = inject(Realtime);
  private readonly inbox = inject(Inbox).feed('portal');
  private syncing = false;
  private tempId = 0;
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  protected readonly t = t;
  protected readonly maxLength = MAX_LENGTH;

  readonly open = input.required<boolean>();
  readonly reservation = input.required<PublicReservation>();
  readonly closed = output<void>();
  readonly read = output<void>();
  readonly sent = output<{ body: string; createdAt: string }>();

  protected readonly messages = signal<ChatItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal('');
  protected readonly sendError = signal('');
  protected readonly chatClosed = signal(false);
  protected readonly draft = signal('');
  protected readonly now = signal(Date.now());
  protected readonly status = this.realtime.status('portal');

  private readonly code = computed(() => this.reservation().code);
  protected readonly timeZone = computed(() => this.reservation().branch.timezone);
  protected readonly subtitle = computed(() =>
    t('portal.chat.subtitle', {
      optica: this.reservation().optica.name,
      code: this.reservation().code,
    }),
  );
  protected readonly canSend = computed(
    () => this.draft().trim().length > 0 && this.draft().length <= MAX_LENGTH,
  );

  constructor() {
    effect(() => {
      if (this.open()) {
        const code = this.code();
        untracked(() => void this.start(code));
      }
    });
    effect((onCleanup) => {
      if (this.open()) onCleanup(this.inbox.watchChat(this.code()));
    });
    liveRefresh('portal', [], () => this.sync());
    this.realtime
      .on('portal', 'chat.message')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => this.onMessage(event));
    this.realtime
      .on('portal', 'chat.read')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => this.onRead(event));
  }

  private async start(code: string): Promise<void> {
    this.messages.set([]);
    this.draft.set('');
    this.loadError.set('');
    this.sendError.set('');
    this.chatClosed.set(false);
    await this.load(code);
  }

  protected async load(code = this.reservation().code): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const incoming = await this.api.reservationMessages(code);
      this.messages.set(incoming.map((item) => ({ ...item, state: 'sent' as const })));
      this.read.emit();
      this.scrollToEnd();
    } catch (reason) {
      this.loadError.set(apiErrorMessage(reason));
    } finally {
      this.loading.set(false);
    }
  }

  private async sync(): Promise<void> {
    if (!this.open() || this.syncing || this.loading()) return;
    this.syncing = true;
    const code = this.reservation().code;
    try {
      const incoming = await this.api.reservationMessages(code);
      if (code !== this.reservation().code) return;
      this.now.set(Date.now());
      const nearEnd = this.isNearEnd();
      this.messages.update((current) => [
        ...incoming.map((item) => ({ ...item, state: 'sent' as const })),
        ...current.filter((item) => item.state !== 'sent'),
      ]);
      this.read.emit();
      if (nearEnd) this.scrollToEnd();
    } catch {
      // La siguiente reconexión o consulta lo reintenta.
    } finally {
      this.syncing = false;
    }
  }

  private onMessage(event: ChatMessageEvent): void {
    if (!this.open() || event.code !== this.reservation().code) return;
    const message = event.message;
    if (this.messages().some((item) => item.id === message.id)) return;
    const own = message.sender === 'customer';
    if (own && this.messages().some((item) => item.state === 'sending')) return;
    this.now.set(Date.now());
    const nearEnd = this.isNearEnd();
    this.messages.update((current) => {
      const sent = mergeMessages(
        current.filter((item) => item.state === 'sent'),
        [message],
      ).map((item) => ({ ...item, state: 'sent' as const }));
      return [...sent, ...current.filter((item) => item.state !== 'sent')];
    });
    if (!own) {
      this.read.emit();
      if (!document.hidden) void this.markSeen(message.id);
    }
    if (nearEnd || own) this.scrollToEnd();
  }

  private async markSeen(lastId: number): Promise<void> {
    try {
      await this.api.reservationMessages(this.reservation().code, lastId);
    } catch {
      // Quedan por leer hasta la próxima vez que se abra.
    }
  }

  private onRead(event: ChatReadEvent): void {
    if (event.code !== this.reservation().code || event.reader !== 'optica') return;
    const readAt = new Date().toISOString();
    this.messages.update((current) =>
      current.map((item) =>
        item.sender === 'customer' && item.id > 0 && item.id <= event.upToId && !item.readAt
          ? { ...item, readAt }
          : item,
      ),
    );
  }

  protected onKeydown(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.shiftKey || key.isComposing) return;
    key.preventDefault();
    void this.send();
  }

  protected async send(): Promise<void> {
    const body = this.draft().trim();
    if (!body || body.length > MAX_LENGTH || this.chatClosed()) return;
    this.draft.set('');
    this.sendError.set('');
    const optimistic: ChatItem = {
      id: --this.tempId,
      sender: 'customer',
      senderName: '',
      body,
      readAt: null,
      createdAt: new Date().toISOString(),
      state: 'sending',
    };
    this.messages.update((current) => [...current, optimistic]);
    this.scrollToEnd();
    await this.deliver(optimistic);
  }

  private async deliver(item: ChatItem): Promise<void> {
    const code = this.reservation().code;
    this.replace(item.id, { ...item, state: 'sending' });
    try {
      const saved = await this.api.sendReservationMessage(code, item.body);
      this.messages.update((current) => {
        const rest = current.filter((entry) => entry.id !== item.id && entry.id !== saved.id);
        const sent = [
          ...rest.filter((entry) => entry.state === 'sent'),
          { ...saved, state: 'sent' as const },
        ];
        sent.sort((a, b) => a.id - b.id);
        return [...sent, ...rest.filter((entry) => entry.state !== 'sent')];
      });
      this.sent.emit({ body: saved.body, createdAt: saved.createdAt });
      this.scrollToEnd();
    } catch (reason) {
      if (apiErrorCode(reason) === 'CHAT_CLOSED') {
        this.chatClosed.set(true);
        this.messages.update((current) => current.filter((entry) => entry.id !== item.id));
        return;
      }
      this.replace(item.id, { ...item, state: 'failed' });
      this.sendError.set(apiErrorMessage(reason));
    }
  }

  protected retry(item: ChatItem): void {
    this.sendError.set('');
    void this.deliver(item);
  }

  protected discard(item: ChatItem): void {
    this.sendError.set('');
    this.messages.update((current) => current.filter((entry) => entry.id !== item.id));
  }

  private replace(id: number, next: ChatItem): void {
    this.messages.update((current) => current.map((entry) => (entry.id === id ? next : entry)));
  }

  protected time(iso: string): string {
    return messageTime(iso, this.now(), this.timeZone());
  }

  protected showAuthor(index: number): boolean {
    const list = this.messages();
    const item = list[index];
    return item.sender === 'optica' && (index === 0 || list[index - 1].sender !== 'optica');
  }

  private isNearEnd(): boolean {
    const element = this.list()?.nativeElement;
    if (!element) return true;
    return element.scrollHeight - element.scrollTop - element.clientHeight < 80;
  }

  private scrollToEnd(): void {
    setTimeout(() => {
      const element = this.list()?.nativeElement;
      if (element) element.scrollTop = element.scrollHeight;
    }, 30);
  }
}
