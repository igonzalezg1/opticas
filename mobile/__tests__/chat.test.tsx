import React from 'react';
import { AppState } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { t } from '../src/app/core/i18n/i18n';
import { ApiError } from '../src/app/core/services/api-error';
import { LoginPage } from '../src/app/pages/login/login';
import { ReservationChatPage } from '../src/app/pages/reservation/reservation-chat-page';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default
);
jest.mock('react-native-image-picker', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: () => Promise.resolve(null),
    setItem: () => Promise.resolve(),
    removeItem: () => Promise.resolve(),
  },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: { id: 4 } }),
  useIsFocused: () => true,
}));
jest.mock('../src/app/core/services/realtime', () => require('../test-support/fake-realtime'));
jest.mock('../src/app/core/services/auth', () => ({
  useAuth: jest.fn(),
}));
jest.mock('../src/app/core/services/toast', () => ({
  useToasts: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }),
}));
jest.mock('../src/app/core/services/session', () => ({
  session: { lastEmail: () => Promise.resolve(null) },
}));
jest.mock('../src/app/core/services/api', () => ({
  api: {
    branches: jest.fn(() =>
      Promise.resolve([{ id: 1, name: 'Centro', active: true, timezone: 'America/Mexico_City' }])
    ),
  },
}));
jest.mock('../src/app/core/services/portal-api', () => ({
  portalApi: {
    reservation: jest.fn(),
    staffReservationMessages: jest.fn(),
    sendStaffReservationMessage: jest.fn(),
  },
}));

const { useAuth } = jest.requireMock('../src/app/core/services/auth');
const { portalApi } = jest.requireMock('../src/app/core/services/portal-api');
const { realtime } = jest.requireMock('../src/app/core/services/realtime');

const reservation = {
  id: 4,
  code: 'AP-1025',
  status: 'confirmed',
  expiresAt: new Date(Date.now() + 5 * 3_600_000).toISOString(),
  resolvedAt: null,
  branch: { id: 1, name: 'Centro' },
  customer: { userId: 6, name: 'Mario Ruiz', phone: '3398765432', email: null },
};

const now = Date.now();
const messages = [
  {
    id: 1,
    sender: 'customer',
    senderName: 'Mario Ruiz',
    body: 'Hola, ¿ya llegó mi armazón?',
    readAt: now,
    createdAt: new Date(now - 60_000).toISOString(),
  },
  {
    id: 2,
    sender: 'optica',
    senderName: 'Ana López',
    body: 'Sí, ya puedes pasar por él.',
    readAt: null,
    createdAt: new Date(now - 30_000).toISOString(),
  },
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

const unmount = (renderer: ReactTestRenderer.ReactTestRenderer) =>
  ReactTestRenderer.act(async () => renderer.unmount());

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ user: { id: 1, role: 'owner' } });
  portalApi.reservation.mockResolvedValue(reservation);
  portalApi.staffReservationMessages.mockResolvedValue(messages);
});

describe('chat del apartado', () => {
  it('pinta los mensajes de ambos lados con el nombre de quien escribió', async () => {
    const renderer = await render(<ReservationChatPage />);
    const screen = text(renderer);
    expect(screen).toContain(t('reservations.chat.title', { name: 'Mario Ruiz' }));
    expect(screen).toContain('Hola, ¿ya llegó mi armazón?');
    expect(screen).toContain('Sí, ya puedes pasar por él.');
    expect(screen).toContain('Ana López');
    expect(screen).toContain(t('reservations.chat.today'));
    expect(screen).toContain(t('reservations.chat.delivered'));
    await unmount(renderer);
  });

  it('agrega la burbuja al enviar', async () => {
    portalApi.sendStaffReservationMessage.mockResolvedValue({
      id: 3,
      sender: 'optica',
      senderName: 'Ana López',
      body: 'Te esperamos hoy',
      readAt: null,
      createdAt: new Date().toISOString(),
    });
    const renderer = await render(<ReservationChatPage />);
    const input = renderer.root.findByProps({
      accessibilityLabel: t('reservations.chat.label'),
    });
    await ReactTestRenderer.act(async () => input.props.onChangeText('Te esperamos hoy'));
    const send = renderer.root.findByProps({ accessibilityLabel: t('reservations.chat.send') });
    await ReactTestRenderer.act(async () => send.props.onPress());
    expect(portalApi.sendStaffReservationMessage).toHaveBeenCalledWith(4, 'Te esperamos hoy');
    expect(text(renderer)).toContain('Te esperamos hoy');
    await unmount(renderer);
  });

  it('recibe un mensaje por evento sin volver a consultar y sin duplicarlo', async () => {
    Object.assign(AppState, { currentState: 'active' });
    const renderer = await render(<ReservationChatPage />);
    const queries = portalApi.staffReservationMessages.mock.calls.length;
    const arrived = {
      id: 3,
      sender: 'customer',
      senderName: 'Mario Ruiz',
      body: 'Voy para allá',
      readAt: null,
      createdAt: new Date().toISOString(),
    };
    const event = { reservationId: 4, code: 'AP-1025', message: arrived };
    await ReactTestRenderer.act(async () => realtime.emit('chat.message', event));
    await ReactTestRenderer.act(async () => realtime.emit('chat.message', event));
    expect(text(renderer).split('Voy para allá')).toHaveLength(2);
    expect(portalApi.staffReservationMessages.mock.calls.length).toBe(queries + 1);
    expect(portalApi.staffReservationMessages).toHaveBeenLastCalledWith(4, 3);
    await unmount(renderer);
  });

  it('ignora los mensajes de otro apartado', async () => {
    const renderer = await render(<ReservationChatPage />);
    await ReactTestRenderer.act(async () =>
      realtime.emit('chat.message', {
        reservationId: 99,
        code: 'AP-9',
        message: { ...messages[0], id: 50, body: 'Otro apartado' },
      })
    );
    expect(text(renderer)).not.toContain('Otro apartado');
    await unmount(renderer);
  });

  it('el eco del mensaje propio no duplica la burbuja', async () => {
    const sent = {
      id: 3,
      sender: 'optica',
      senderName: 'Ana López',
      body: 'Te esperamos hoy',
      readAt: null,
      createdAt: new Date().toISOString(),
    };
    portalApi.sendStaffReservationMessage.mockImplementation(async () => {
      realtime.emit('chat.message', { reservationId: 4, code: 'AP-1025', message: sent });
      return sent;
    });
    const renderer = await render(<ReservationChatPage />);
    const input = renderer.root.findByProps({
      accessibilityLabel: t('reservations.chat.label'),
    });
    await ReactTestRenderer.act(async () => input.props.onChangeText('Te esperamos hoy'));
    const send = renderer.root.findByProps({ accessibilityLabel: t('reservations.chat.send') });
    await ReactTestRenderer.act(async () => send.props.onPress());
    expect(text(renderer).split('Te esperamos hoy')).toHaveLength(2);
    await unmount(renderer);
  });

  it('en solo lectura avisa y no ofrece el campo', async () => {
    useAuth.mockReturnValue({ user: { id: 2, role: 'optometrist' } });
    const renderer = await render(<ReservationChatPage />);
    expect(text(renderer)).toContain(t('reservations.chat.readOnly'));
    expect(
      renderer.root.findAllByProps({ accessibilityLabel: t('reservations.chat.label') })
    ).toHaveLength(0);
    await unmount(renderer);
  });

  it('con el chat cerrado avisa que ya no se puede escribir', async () => {
    portalApi.reservation.mockResolvedValue({
      ...reservation,
      status: 'rejected',
      resolvedAt: new Date(now - 10 * 86_400_000).toISOString(),
    });
    const renderer = await render(<ReservationChatPage />);
    expect(text(renderer)).toContain(t('reservations.chat.closed'));
    await unmount(renderer);
  });
});

describe('acceso con una cuenta que no es del personal', () => {
  it('muestra el mensaje del API y el acceso al portal del cliente', async () => {
    const login = jest.fn().mockRejectedValue(
      new ApiError(403, {
        code: 'WRONG_PORTAL',
        portal: 'portal',
        message: 'Esta cuenta es de cliente.',
      })
    );
    useAuth.mockReturnValue({ login });
    const renderer = await render(<LoginPage />);
    const fields = renderer.root.findAll(
      (node) => node.props.onChangeText && String(node.type) === 'TextInput'
    );
    await ReactTestRenderer.act(async () => fields[0].props.onChangeText('cliente@correo.mx'));
    await ReactTestRenderer.act(async () => fields[1].props.onChangeText('secreto123'));
    const submit = renderer.root.findByProps({ accessibilityLabel: t('auth.login.submit') });
    await ReactTestRenderer.act(async () => submit.props.onPress());
    const screen = text(renderer);
    expect(screen).toContain('Esta cuenta es de cliente.');
    expect(screen).toContain(t('reservations.wrongPortalApp'));
    expect(screen).toContain(t('admin.login.wrongPortal.portal'));
    await unmount(renderer);
  });
});
