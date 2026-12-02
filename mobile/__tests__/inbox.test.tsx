import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { t } from '../src/app/core/i18n/i18n';
import { UserNotification } from '../src/app/core/models/inbox';
import { apiClient } from '../src/app/core/services/api-client';
import { InboxProvider } from '../src/app/core/services/inbox';
import { notificationDestination } from '../src/app/core/utils/inbox-destination';
import { NotificationsPage } from '../src/app/pages/notifications/notifications';
import { InboxBell } from '../src/app/shared/components/inbox-bell/inbox-bell';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default
);

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, []),
  useIsFocused: () => true,
}));
jest.mock('../src/app/core/services/realtime', () => require('../test-support/fake-realtime'));
jest.mock('../src/app/core/services/auth', () => ({ useAuth: () => ({ user: { id: 1 } }) }));
const mockToasts = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('../src/app/core/services/toast', () => ({ useToasts: () => mockToasts }));
jest.mock('../src/app/core/services/api-client', () => ({
  apiClient: { get: jest.fn(), post: jest.fn() },
}));

const { realtime } = jest.requireMock('../src/app/core/services/realtime');
const client = apiClient as jest.Mocked<typeof apiClient>;

const notification = (overrides: Partial<UserNotification>): UserNotification => ({
  id: 1,
  type: 'reservation.new',
  title: 'Apartado nuevo AP-1025',
  body: 'Mario Ruiz apartó un armazón',
  refType: 'reservation',
  refId: 12,
  data: { code: 'AP-1025', branchId: 1 },
  readAt: null,
  createdAt: new Date().toISOString(),
  ...overrides,
});

const items = [
  notification({}),
  notification({
    id: 2,
    type: 'reservation.message',
    title: 'Mensaje de Mario',
    refId: 12,
  }),
  notification({
    id: 3,
    type: 'lab.ready',
    title: 'Orden lista',
    refType: 'lab_order',
    refId: 30,
    readAt: new Date().toISOString(),
  }),
];

async function render(element: React.ReactElement) {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(element);
  });
  return renderer;
}

function collect(node: ReactTestRenderer.ReactTestRendererNode | null): string {
  if (node === null) return '';
  if (typeof node === 'string') return node;
  return (node.children ?? []).map(collect).join(' ');
}

const text = (renderer: ReactTestRenderer.ReactTestRenderer) => {
  const tree = renderer.toJSON();
  return (Array.isArray(tree) ? tree : [tree]).map(collect).join(' ');
};

beforeEach(() => {
  jest.clearAllMocks();
  client.get.mockImplementation(
    (path: string) =>
      Promise.resolve(
        path === '/notifications/unread-count'
          ? { unread: 2 }
          : { items, total: items.length, page: 1, limit: 20 }
      ) as never
  );
  client.post.mockImplementation(
    (path: string) =>
      Promise.resolve(
        path.endsWith('/read-all') ? { unread: 0 } : { id: 1, readAt: 'x', unread: 1 }
      ) as never
  );
});

describe('campanita', () => {
  it('muestra el contador y lo actualiza con los eventos en vivo', async () => {
    const renderer = await render(
      <InboxProvider>
        <InboxBell />
      </InboxProvider>
    );
    expect(text(renderer)).toContain('2');

    await ReactTestRenderer.act(async () => {
      realtime.emit('notification.created', {
        notification: notification({ id: 9, title: 'Contacto nuevo', type: 'lead.new' }),
      });
      realtime.emit('notification.count', { unread: 3 });
    });
    expect(text(renderer)).toContain('3');
    expect(mockToasts.info).toHaveBeenCalledWith('Contacto nuevo');

    await ReactTestRenderer.act(async () => realtime.emit('notification.count', { unread: 120 }));
    expect(text(renderer)).toContain('99+');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('lleva a la lista al tocar la campana', async () => {
    const renderer = await render(
      <InboxProvider>
        <InboxBell />
      </InboxProvider>
    );
    const bell = renderer.root.findByProps({ accessibilityRole: 'button' });
    await ReactTestRenderer.act(async () => bell.props.onPress());
    expect(mockNavigate).toHaveBeenCalledWith('Notifications');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('lista las notificaciones y al tocar una la marca leída y abre su pantalla', async () => {
    const renderer = await render(
      <InboxProvider>
        <NotificationsPage />
      </InboxProvider>
    );
    const screen = text(renderer);
    expect(screen).toContain('Apartado nuevo AP-1025');
    expect(screen).toContain('Mensaje de Mario');
    expect(screen).toContain(t('inbox.markAll'));

    const chat = renderer.root.findByProps({
      accessibilityLabel: 'Mensaje de Mario. Mario Ruiz apartó un armazón',
    });
    await ReactTestRenderer.act(async () => chat.props.onPress());
    expect(client.post).toHaveBeenCalledWith('/notifications/2/read');
    expect(mockNavigate).toHaveBeenCalledWith('ReservationChat', { id: 12 });

    const lab = renderer.root.findByProps({
      accessibilityLabel: 'Orden lista. Mario Ruiz apartó un armazón',
    });
    await ReactTestRenderer.act(async () => lab.props.onPress());
    expect(mockNavigate).toHaveBeenCalledWith('LabOrder', { id: 30 });
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('marca todas como leídas', async () => {
    const renderer = await render(
      <InboxProvider>
        <NotificationsPage />
      </InboxProvider>
    );
    const markAll = renderer.root.findByProps({ accessibilityLabel: t('inbox.markAll') });
    await ReactTestRenderer.act(async () => markAll.props.onPress());
    expect(client.post).toHaveBeenCalledWith('/notifications/read-all');
    expect(text(renderer)).not.toContain(t('inbox.markAll'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('no avisa con toast del mensaje de un chat que ya está a la vista', async () => {
    const Watcher = () => {
      const { useInbox } = require('../src/app/core/services/inbox');
      const { watchChat } = useInbox();
      React.useEffect(() => watchChat(12), [watchChat]);
      return null;
    };
    const renderer = await render(
      <InboxProvider>
        <Watcher />
      </InboxProvider>
    );
    await ReactTestRenderer.act(async () =>
      realtime.emit('notification.created', {
        notification: notification({ id: 20, type: 'reservation.message', title: 'Hola' }),
      })
    );
    expect(mockToasts.info).not.toHaveBeenCalled();
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('destino de una notificación', () => {
  it('traduce cada tipo a una pantalla de la app', () => {
    expect(notificationDestination(notification({}))).toEqual({
      name: 'Reservation',
      params: { id: 12 },
    });
    expect(
      notificationDestination(notification({ refType: 'lead', refId: 3, type: 'lead.new' }))
    ).toEqual({ name: 'Leads' });
    expect(
      notificationDestination(notification({ refType: 'product', refId: 8, type: 'stock.low' }))
    ).toEqual({ name: 'Product', params: { id: 8 } });
    expect(
      notificationDestination(
        notification({ refType: 'appointment', refId: 5, type: 'appointment.scheduled', data: {} })
      )
    ).toEqual({ name: 'Agenda' });
    expect(
      notificationDestination(
        notification({ refType: 'staff', refId: 5, type: 'staff.join_request' })
      )
    ).toEqual({ name: 'Staff' });
  });
});
