import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { t, tCount } from '../src/app/core/i18n/i18n';
import { sessionWhen } from '../src/app/core/utils/dates';
import { ApiError } from '../src/app/core/services/api-error';
import { InventoryPage } from '../src/app/pages/inventory/inventory';
import { LeadsPage } from '../src/app/pages/leads/leads';
import { ReservationsPage } from '../src/app/pages/reservations/reservations';

jest.mock('../src/app/core/services/realtime', () => require('../test-support/fake-realtime'));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default
);
jest.mock('react-native-image-picker', () => ({}));
jest.mock('../src/app/core/services/api-client', () => ({
  mediaUrl: (url: string | null | undefined) => url ?? null,
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: {} }),
  useIsFocused: () => true,
}));
jest.mock('../src/app/core/services/auth', () => ({
  useAuth: () => ({
    user: { id: 1, role: 'owner', branchId: null, optica: { id: 1, name: 'Óptica Centro' } },
  }),
}));
jest.mock('../src/app/core/services/toast', () => ({
  useToasts: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }),
}));
jest.mock('../src/app/core/services/api', () => ({
  api: {
    branches: jest.fn(() =>
      Promise.resolve([{ id: 1, name: 'Centro', active: true, timezone: 'America/Mexico_City' }])
    ),
  },
}));
jest.mock('../src/app/core/services/catalog-api', () => ({
  catalogApi: { products: jest.fn(), lowStock: jest.fn() },
}));
jest.mock('../src/app/core/services/portal-api', () => ({
  portalApi: {
    reservations: jest.fn(),
    reservationSummary: jest.fn(),
    leads: jest.fn(),
  },
}));

const { catalogApi } = jest.requireMock('../src/app/core/services/catalog-api');
const { portalApi } = jest.requireMock('../src/app/core/services/portal-api');

const page = <T,>(items: T[]) => ({ items, total: items.length, page: 1, limit: 20 });

const product = {
  id: 7,
  kind: 'frame',
  sku: 'RB-3025',
  barcode: null,
  name: 'Ray-Ban Aviator',
  brand: 'Ray-Ban',
  model: 'Aviator',
  color: 'Dorado',
  price: 2500,
  tracksStock: true,
  published: true,
  active: true,
  images: [],
  stock: { branchId: 1, quantity: 5, reserved: 1, available: 4, minQuantity: 2 },
};

const reservation = {
  id: 3,
  code: 'AP-1024',
  status: 'pending',
  quantity: 1,
  price: 2500,
  customerName: 'Laura Pérez',
  customerPhone: '3312345678',
  expiresAt: new Date(Date.now() + 5 * 3_600_000).toISOString(),
  product: { id: 7, name: 'Ray-Ban Aviator', images: [] },
  branch: { id: 1, name: 'Centro' },
  customer: { userId: 5, name: 'Laura Pérez', phone: '3312345678', email: null },
  unreadMessages: 0,
  lastMessage: null,
  appointment: null,
};

const withChat = {
  ...reservation,
  id: 4,
  code: 'AP-1025',
  status: 'confirmed',
  customerName: 'Mario Ruiz',
  customer: { userId: 6, name: 'Mario Ruiz', phone: '3398765432', email: null },
  unreadMessages: 2,
  lastMessage: {
    sender: 'customer',
    body: 'Llego a las cuatro por mis lentes',
    createdAt: new Date().toISOString(),
  },
  appointment: {
    id: 11,
    startsAt: '2026-12-03T22:00:00.000Z',
    endsAt: '2026-12-03T22:30:00.000Z',
    status: 'scheduled',
  },
};

const lead = {
  id: 9,
  status: 'new',
  name: 'Marco Díaz',
  phone: '3398765432',
  email: null,
  message: 'Quiero cotizar unas micas',
  branch: null,
  product: null,
};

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

beforeEach(() => jest.clearAllMocks());

describe('inventario', () => {
  it('pinta los productos con su existencia', async () => {
    catalogApi.products.mockResolvedValue(page([product]));
    catalogApi.lowStock.mockResolvedValue([product]);
    const renderer = await render(<InventoryPage />);
    const screen = text(renderer);
    expect(screen).toContain('Ray-Ban Aviator');
    expect(screen).toContain(t('inventory.badges.published'));
    expect(screen).toContain(t('inventory.actions.unpublish'));
    expect(screen).toContain(t('inventory.seeLowStock'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('avisa cuando no hay productos', async () => {
    catalogApi.products.mockResolvedValue(page([]));
    catalogApi.lowStock.mockResolvedValue([]);
    const renderer = await render(<InventoryPage />);
    expect(text(renderer)).toContain(t('inventory.empty'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('muestra el error del API', async () => {
    catalogApi.products.mockRejectedValue(new ApiError(500, { message: 'Falló el servidor' }));
    catalogApi.lowStock.mockResolvedValue([]);
    const renderer = await render(<InventoryPage />);
    expect(text(renderer)).toContain('Falló el servidor');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('bandeja de apartados', () => {
  beforeEach(() => {
    portalApi.reservationSummary.mockResolvedValue({
      counts: { pending: 4, confirmed: 2 },
      expiringSoon: 1,
      unreadMessages: 2,
    });
    portalApi.leads.mockResolvedValue({ ...page([]), total: 3 });
  });

  it('pinta los apartados con folio, cliente y botón de confirmar', async () => {
    portalApi.reservations.mockResolvedValue(page([reservation]));
    const renderer = await render(<ReservationsPage />);
    const screen = text(renderer);
    expect(screen).toContain('AP-1024');
    expect(screen).toContain('Laura Pérez');
    expect(screen).toContain(t('reservations.status.pending'));
    expect(screen).toContain(t('reservations.confirm'));
    expect(screen).toContain(t('reservations.summary.expiringSoon'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('pinta mensajes sin leer, último mensaje y cita para recoger, y los pone primero', async () => {
    portalApi.reservations.mockResolvedValue(
      page([{ ...reservation, status: 'confirmed' }, withChat])
    );
    const renderer = await render(<ReservationsPage />);
    const screen = text(renderer);
    expect(screen).toContain(tCount('reservations.unread', 2));
    expect(screen).toContain(`${t('reservations.lastFrom.customer')}: Llego a las cuatro`);
    expect(screen).toContain(
      t('reservations.pickup', {
        when: sessionWhen(withChat.appointment.startsAt, 'America/Mexico_City'),
      })
    );
    expect(screen).toContain(t('reservations.summary.unread'));
    expect(screen.indexOf('AP-1025')).toBeLessThan(screen.indexOf('AP-1024'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('muestra el estado vacío de pendientes', async () => {
    portalApi.reservations.mockResolvedValue(page([]));
    const renderer = await render(<ReservationsPage />);
    expect(text(renderer)).toContain(t('reservations.empty.pending'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('muestra el error del API', async () => {
    portalApi.reservations.mockRejectedValue(new ApiError(500, { message: 'Sin conexión' }));
    const renderer = await render(<ReservationsPage />);
    expect(text(renderer)).toContain('Sin conexión');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('contactos del portal', () => {
  it('pinta el contacto con su mensaje y acciones', async () => {
    portalApi.leads.mockResolvedValue(page([lead]));
    const renderer = await render(<LeadsPage />);
    const screen = text(renderer);
    expect(screen).toContain('Marco Díaz');
    expect(screen).toContain('Quiero cotizar unas micas');
    expect(screen).toContain(t('reservations.leads.markContacted'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('muestra el estado vacío', async () => {
    portalApi.leads.mockResolvedValue(page([]));
    const renderer = await render(<LeadsPage />);
    expect(text(renderer)).toContain(t('reservations.leads.empty'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});
