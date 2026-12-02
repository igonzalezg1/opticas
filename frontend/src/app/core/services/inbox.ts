import {
  effect,
  inject,
  Injectable,
  Injector,
  runInInjectionContext,
  signal,
  untracked,
  computed,
} from '@angular/core';
import { Subject } from 'rxjs';
import {
  NotificationPage,
  NotificationReadResult,
  UnreadCount,
  UserNotification,
} from '../models/inbox';
import { apiErrorMessage } from '../utils/format';
import { appendPage, applyAllRead, applyCreated, applyRead } from '../utils/realtime';
import { AdminAuth } from './admin-auth';
import { ApiClient, SessionKind } from './api-client';
import { Auth } from './auth';
import { CustomerAuth } from './customer-auth';
import { Realtime } from './realtime';
import { SessionAuth } from './session-auth';
import { Toasts } from './toast';

const PAGE_SIZE = 20;

/** Notificaciones de un tipo de sesión: lista, total sin leer y avisos en vivo. */
export class InboxFeed {
  readonly items = signal<UserNotification[]>([]);
  readonly unread = signal(0);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly loadingMore = signal(false);
  readonly error = signal('');
  readonly arrived = new Subject<UserNotification>();
  readonly openPanels = signal(0);
  readonly hasMore = computed(() => this.items().length < this.total());

  private readonly watchedChats = new Map<string | number, number>();
  private loaded = false;
  private nextPage = 2;
  private generation = 0;

  constructor(
    readonly kind: SessionKind,
    private readonly session: SessionAuth,
    private readonly client: ApiClient,
    private readonly realtime: Realtime,
    private readonly toasts: Toasts,
  ) {
    effect(() => {
      const loggedIn = this.session.isLoggedIn();
      untracked(() => (loggedIn ? void this.refreshCount() : this.reset()));
    });
    this.realtime.on(kind, 'notification.created').subscribe(({ notification }) => {
      this.items.update((list) => applyCreated(list, notification));
      this.total.update((total) => Math.max(total, this.items().length));
      if (!notification.readAt) {
        this.arrived.next(notification);
        if (this.openPanels() === 0 && !this.isChatWatched(notification)) {
          this.toasts.info(notification.title);
        }
      }
    });
    this.realtime.on(kind, 'notification.count').subscribe(({ unread }) => {
      this.unread.set(unread);
      const unreadInList = this.items().filter((item) => !item.readAt).length;
      if (this.loaded && unreadInList > unread) void this.load();
    });
    this.realtime.resync(kind).subscribe(() => {
      void this.refreshCount();
      if (this.loaded) void this.load();
    });
  }

  async refreshCount(): Promise<void> {
    try {
      this.unread.set((await this.client.get<UnreadCount>('/notifications/unread-count')).unread);
    } catch {
      // El contador es accesorio: si falla se queda como estaba.
    }
  }

  async load(): Promise<void> {
    const generation = ++this.generation;
    this.loaded = true;
    this.loading.set(this.items().length === 0);
    this.error.set('');
    try {
      const page = await this.client.get<NotificationPage>('/notifications', {
        page: 1,
        limit: PAGE_SIZE,
      });
      if (generation !== this.generation) return;
      this.items.set(page.items);
      this.total.set(page.total);
      this.nextPage = 2;
    } catch (reason) {
      if (generation === this.generation) this.error.set(apiErrorMessage(reason));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  async loadMore(): Promise<void> {
    if (this.loadingMore() || !this.hasMore()) return;
    const generation = this.generation;
    this.loadingMore.set(true);
    try {
      const page = await this.client.get<NotificationPage>('/notifications', {
        page: this.nextPage,
        limit: PAGE_SIZE,
      });
      if (generation !== this.generation) return;
      this.items.update((list) => appendPage(list, page.items));
      this.total.set(page.total);
      this.nextPage++;
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.loadingMore.set(false);
    }
  }

  async markRead(item: UserNotification): Promise<void> {
    if (item.readAt) return;
    const readAt = new Date().toISOString();
    this.items.update((list) => applyRead(list, item.id, readAt));
    this.unread.update((count) => Math.max(0, count - 1));
    try {
      const result = await this.client.post<NotificationReadResult>(
        `/notifications/${item.id}/read`,
      );
      this.unread.set(result.unread);
    } catch {
      void this.refreshCount();
    }
  }

  async markAllRead(): Promise<void> {
    this.items.update((list) => applyAllRead(list, new Date().toISOString()));
    this.unread.set(0);
    try {
      await this.client.post<UnreadCount>('/notifications/read-all');
    } catch {
      void this.refreshCount();
    }
  }

  /** Mientras un chat está a la vista, sus mensajes nuevos no avisan con toast. Regresa quien lo suelta. */
  watchChat(key: string | number): () => void {
    this.watchedChats.set(key, (this.watchedChats.get(key) ?? 0) + 1);
    return () => {
      const count = (this.watchedChats.get(key) ?? 1) - 1;
      if (count <= 0) this.watchedChats.delete(key);
      else this.watchedChats.set(key, count);
    };
  }

  private isChatWatched(notification: UserNotification): boolean {
    if (notification.type !== 'reservation.message' || document.hidden) return false;
    const code = notification.data?.['code'];
    return (
      (notification.refId !== null && this.watchedChats.has(notification.refId)) ||
      (typeof code === 'string' && this.watchedChats.has(code))
    );
  }

  setPanelOpen(open: boolean): void {
    this.openPanels.update((count) => Math.max(0, count + (open ? 1 : -1)));
    if (open) void this.load();
  }

  private reset(): void {
    this.generation++;
    this.loaded = false;
    this.items.set([]);
    this.total.set(0);
    this.unread.set(0);
    this.error.set('');
  }
}

/** Una campanita por tipo de sesión; se crea al pedirla por primera vez. */
@Injectable({ providedIn: 'root' })
export class Inbox {
  private readonly injector = inject(Injector);
  private readonly feeds = new Map<SessionKind, InboxFeed>();

  feed(kind: SessionKind): InboxFeed {
    let feed = this.feeds.get(kind);
    if (!feed) {
      feed = untracked(() =>
        runInInjectionContext(this.injector, () => {
          const sessions: Record<SessionKind, SessionAuth> = {
            panel: inject(Auth),
            portal: inject(CustomerAuth),
            admin: inject(AdminAuth),
          };
          return new InboxFeed(
            kind,
            sessions[kind],
            inject(ApiClient).withSession(kind),
            inject(Realtime),
            inject(Toasts),
          );
        }),
      );
      this.feeds.set(kind, feed);
    }
    return feed;
  }
}
