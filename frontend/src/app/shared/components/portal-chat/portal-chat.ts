import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../../core/i18n/i18n';
import { ChatMessage, PublicReservation } from '../../../core/models/portal';
import { PortalApi } from '../../../core/services/portal-api';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { lastMessageId, mergeMessages, messageTime } from '../../../core/utils/portal';
import { ErrorNote } from '../error-note/error-note';
import { Modal } from '../modal/modal';

const POLL_MS = 5_000;
const MAX_LENGTH = 1000;

interface ChatItem extends ChatMessage {
  state: 'sent' | 'sending' | 'failed';
}

/** Conversación con la óptica sobre un apartado; consulta cada 5 s mientras está abierta. */
@Component({
  selector: 'app-portal-chat',
  imports: [FormsModule, ErrorNote, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:visibilitychange)': 'onVisibility()' },
  templateUrl: './portal-chat.html',
})
export class PortalChat {
  private readonly api = inject(PortalApi);
  private timer: ReturnType<typeof setInterval> | undefined;
  private polling = false;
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
      } else {
        untracked(() => this.stop());
      }
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  private async start(code: string): Promise<void> {
    this.stop();
    this.messages.set([]);
    this.draft.set('');
    this.loadError.set('');
    this.sendError.set('');
    this.chatClosed.set(false);
    await this.load(code);
    if (!this.open() || this.reservation().code !== code) return;
    this.timer = setInterval(() => void this.poll(), POLL_MS);
  }

  private stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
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

  protected onVisibility(): void {
    if (!document.hidden && this.open() && this.timer) void this.poll();
  }

  private async poll(): Promise<void> {
    if (document.hidden || this.polling || this.loading()) return;
    this.polling = true;
    const code = this.reservation().code;
    try {
      const after = lastMessageId(this.messages().filter((item) => item.state === 'sent'));
      const incoming = await this.api.reservationMessages(code, after);
      if (incoming.length === 0 || code !== this.reservation().code) return;
      this.now.set(Date.now());
      const nearEnd = this.isNearEnd();
      this.messages.update((current) => {
        const pending = current.filter((item) => item.state !== 'sent');
        const merged = mergeMessages(
          current.filter((item) => item.state === 'sent'),
          incoming,
        ).map((item) => ({ ...item, state: 'sent' as const }));
        return [...merged, ...pending];
      });
      this.read.emit();
      if (nearEnd) this.scrollToEnd();
    } catch {
      // La próxima consulta lo reintenta; un fallo de red no interrumpe la lectura.
    } finally {
      this.polling = false;
    }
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
