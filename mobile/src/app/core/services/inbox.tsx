import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import {
  NotificationPage,
  NotificationReadResult,
  UnreadCount,
  UserNotification,
} from '../models/inbox';
import { apiErrorMessage } from '../utils/format';
import { appendPage, applyAllRead, applyCreated, applyRead } from '../utils/realtime';
import { apiClient } from './api-client';
import { realtime, RealtimeChannel } from './realtime';
import { useAuth } from './auth';
import { useToasts } from './toast';

const PAGE_SIZE = 20;

export interface InboxState {
  items: UserNotification[];
  unread: number;
  total: number;
  loading: boolean;
  loadingMore: boolean;
  error: string;
}

const EMPTY: InboxState = {
  items: [],
  unread: 0,
  total: 0,
  loading: false,
  loadingMore: false,
  error: '',
};

interface Client {
  get<T>(path: string, params?: Record<string, string | number>): Promise<T>;
  post<T>(path: string): Promise<T>;
}

/** Notificaciones del personal: lista, total sin leer y avisos en vivo. */
export class InboxStore {
  private state = EMPTY;
  private readonly listeners = new Set<() => void>();
  private readonly watchedChats = new Map<string | number, number>();
  private readonly stops: Array<() => void> = [];
  private openPanels = 0;
  private loaded = false;
  private nextPage = 2;
  private generation = 0;

  constructor(
    private readonly client: Client,
    channel: RealtimeChannel,
    private readonly notify: (title: string) => void
  ) {
    this.stops.push(
      channel.on('notification.created', (data) =>
        this.onCreated((data as { notification: UserNotification }).notification)
      ),
      channel.on('notification.count', (data) => this.onCount((data as UnreadCount).unread)),
      channel.onResync(() => {
        this.refreshCount();
        if (this.loaded) this.load();
      })
    );
    this.refreshCount();
  }

  dispose(): void {
    this.generation++;
    this.stops.forEach((stop) => stop());
    this.listeners.clear();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): InboxState => this.state;

  private set(change: Partial<InboxState>): void {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  private onCreated(notification: UserNotification): void {
    const items = applyCreated(this.state.items, notification);
    this.set({ items, total: Math.max(this.state.total, items.length) });
    if (!notification.readAt && this.openPanels === 0 && !this.isChatWatched(notification)) {
      this.notify(notification.title);
    }
  }

  private onCount(unread: number): void {
    this.set({ unread });
    const unreadInList = this.state.items.filter((item) => !item.readAt).length;
    if (this.loaded && unreadInList > unread) this.load();
  }

  async refreshCount(): Promise<void> {
    try {
      const { unread } = await this.client.get<UnreadCount>('/notifications/unread-count');
      this.set({ unread });
    } catch {
      // El contador es accesorio: si falla se queda como estaba.
    }
  }

  async load(): Promise<void> {
    const generation = ++this.generation;
    this.loaded = true;
    this.set({ loading: this.state.items.length === 0, error: '' });
    try {
      const page = await this.client.get<NotificationPage>('/notifications', {
        page: 1,
        limit: PAGE_SIZE,
      });
      if (generation !== this.generation) return;
      this.nextPage = 2;
      this.set({ items: page.items, total: page.total });
    } catch (reason) {
      if (generation === this.generation) this.set({ error: apiErrorMessage(reason) });
    } finally {
      if (generation === this.generation) this.set({ loading: false });
    }
  }

  get hasMore(): boolean {
    return this.state.items.length < this.state.total;
  }

  async loadMore(): Promise<void> {
    if (this.state.loadingMore || this.state.loading || !this.hasMore) return;
    const generation = this.generation;
    this.set({ loadingMore: true });
    try {
      const page = await this.client.get<NotificationPage>('/notifications', {
        page: this.nextPage,
        limit: PAGE_SIZE,
      });
      if (generation !== this.generation) return;
      this.nextPage++;
      this.set({ items: appendPage(this.state.items, page.items), total: page.total });
    } catch (reason) {
      this.set({ error: apiErrorMessage(reason) });
    } finally {
      this.set({ loadingMore: false });
    }
  }

  async markRead(item: UserNotification): Promise<void> {
    if (item.readAt) return;
    const readAt = new Date().toISOString();
    this.set({
      items: applyRead(this.state.items, item.id, readAt),
      unread: Math.max(0, this.state.unread - 1),
    });
    try {
      const result = await this.client.post<NotificationReadResult>(
        `/notifications/${item.id}/read`
      );
      this.set({ unread: result.unread });
    } catch {
      this.refreshCount();
    }
  }

  async markAllRead(): Promise<void> {
    this.set({ items: applyAllRead(this.state.items, new Date().toISOString()), unread: 0 });
    try {
      await this.client.post<UnreadCount>('/notifications/read-all');
    } catch {
      this.refreshCount();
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

  /** La lista de notificaciones a la vista ya muestra lo nuevo: no hace falta el toast. */
  setPanelOpen(open: boolean): void {
    this.openPanels = Math.max(0, this.openPanels + (open ? 1 : -1));
    if (open) this.load();
  }

  private isChatWatched(notification: UserNotification): boolean {
    if (notification.type !== 'reservation.message') return false;
    const code = notification.data?.code;
    return (
      (notification.refId !== null && this.watchedChats.has(notification.refId)) ||
      (typeof code === 'string' && this.watchedChats.has(code))
    );
  }
}

export interface Inbox extends InboxState {
  hasMore: boolean;
  load(): Promise<void>;
  loadMore(): Promise<void>;
  markRead(item: UserNotification): Promise<void>;
  markAllRead(): Promise<void>;
  watchChat(key: string | number): () => void;
  setPanelOpen(open: boolean): void;
}

const INERT_ACTIONS = {
  load: async () => undefined,
  loadMore: async () => undefined,
  markRead: async () => undefined,
  markAllRead: async () => undefined,
  watchChat: () => () => undefined,
  setPanelOpen: () => undefined,
};

const NO_SUBSCRIBE = () => () => undefined;
const NO_STATE = () => EMPTY;

const InboxContext = createContext<InboxStore | null>(null);

/** Crea la bandeja con la sesión del personal; sin sesión no hay bandeja. */
export function InboxProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const toasts = useToasts();
  const toastsRef = useRef(toasts);
  toastsRef.current = toasts;
  const userId = user?.id ?? null;
  const store = useMemo(
    () =>
      userId === null
        ? null
        : new InboxStore(apiClient, realtime, (title) => toastsRef.current.info(title)),
    [userId]
  );
  useEffect(() => () => store?.dispose(), [store]);
  return <InboxContext.Provider value={store}>{children}</InboxContext.Provider>;
}

type Actions = Pick<
  Inbox,
  'load' | 'loadMore' | 'markRead' | 'markAllRead' | 'watchChat' | 'setPanelOpen'
>;

/** Sin proveedor o sin sesión regresa una bandeja vacía que no hace nada. */
export function useInbox(): Inbox {
  const store = useContext(InboxContext);
  const state = useSyncExternalStore(store?.subscribe ?? NO_SUBSCRIBE, store?.getState ?? NO_STATE);
  const actions = useMemo<Actions>(
    () =>
      store
        ? {
            load: () => store.load(),
            loadMore: () => store.loadMore(),
            markRead: (item) => store.markRead(item),
            markAllRead: () => store.markAllRead(),
            watchChat: (key) => store.watchChat(key),
            setPanelOpen: (open) => store.setPanelOpen(open),
          }
        : INERT_ACTIONS,
    [store]
  );
  return { ...state, hasMore: state.items.length < state.total, ...actions };
}
