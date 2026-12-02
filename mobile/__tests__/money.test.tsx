import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { t } from '../src/app/core/i18n/i18n';
import { SaleDetail, SaleSummary } from '../src/app/core/models/money';
import { moneyApi } from '../src/app/core/services/money-api';
import { CashPage } from '../src/app/pages/cash/cash';
import { NewSalePage } from '../src/app/pages/new-sale/new-sale';
import { SalePage } from '../src/app/pages/sale/sale';
import { SalesPage } from '../src/app/pages/sales/sales';

jest.mock('../src/app/core/services/realtime', () => require('../test-support/fake-realtime'));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default
);
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: { id: 7 } }),
  useIsFocused: () => true,
}));
jest.mock('../src/app/core/services/auth', () => ({
  useAuth: () => ({ user: { id: 1, role: 'owner', branchId: null, name: 'Ana' } }),
}));
jest.mock('../src/app/core/services/toast', () => ({
  useToasts: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn(), dismiss: jest.fn() }),
  useToastList: () => [],
}));
jest.mock('../src/app/core/services/api', () => ({
  api: {
    branches: jest.fn(() =>
      Promise.resolve([{ id: 1, name: 'Centro', active: true, timezone: 'America/Mexico_City' }])
    ),
    staffOptions: jest.fn(() => Promise.resolve([{ id: 1, name: 'Ana', role: 'owner' }])),
  },
}));
jest.mock('../src/app/core/services/money-api', () => ({
  moneyApi: {
    sales: jest.fn(),
    sale: jest.fn(),
    currentCash: jest.fn(),
    cashSessions: jest.fn(),
    createSale: jest.fn(),
    uploadFile: jest.fn(),
    patientExams: jest.fn(() => Promise.resolve([])),
  },
}));
jest.mock('../src/app/core/utils/images', () => ({
  pickImage: jest.fn(() => Promise.resolve('AAAA')),
}));
jest.mock('../src/app/pages/new-sale/sale-items-section', () => ({
  SaleItemsSection: ({ onChange }: { onChange: (lines: unknown[]) => void }) =>
    require('react').createElement(require('react-native').Pressable, {
      accessibilityLabel: 'agregar-partida',
      onPress: () =>
        onChange([
          {
            key: 'l1',
            productId: null,
            kind: 'lens',
            description: 'Micas',
            sku: null,
            quantity: 1,
            unitPrice: 800,
            discount: 0,
            lensDetail: {},
            available: null,
          },
        ]),
    }),
}));
jest.mock('../src/app/shared/components/rx-editor/rx-editor', () => ({
  RxEditor: ({ onChange }: { onChange: (rx: unknown) => void }) =>
    require('react').createElement(require('react-native').Pressable, {
      accessibilityLabel: 'capturar-receta',
      onPress: () =>
        onChange({
          od: { sphere: -1.5, cylinder: null, axis: null, add: null },
          os: { sphere: -1.25, cylinder: null, axis: null, add: null },
        }),
    }),
}));

const mocked = moneyApi as jest.Mocked<typeof moneyApi>;

const summary: SaleSummary = {
  id: 7,
  folio: 'V-000007',
  status: 'open',
  branchId: 1,
  createdAt: '2026-12-01T18:00:00.000Z',
  deliveredAt: null,
  total: 2400,
  paid: 1000,
  balance: 1400,
  patient: { id: 3, name: 'Lucía Pérez', phone: '3312345678' },
  seller: { id: 1, name: 'Ana' },
};

const detail: SaleDetail = {
  ...summary,
  branch: { id: 1, name: 'Centro', timezone: 'America/Mexico_City' },
  examId: null,
  prescriptionFile: null,
  prescription: {
    od: { sphere: -1.5, cylinder: -0.5, axis: 90, add: null },
    os: { sphere: -1.25, cylinder: null, axis: null, add: null },
  },
  notes: 'Entrega el viernes',
  cancelledAt: null,
  cancelReason: null,
  subtotal: 2400,
  discount: 0,
  items: [
    {
      id: 1,
      productId: 4,
      kind: 'frame',
      description: 'Armazón Aviador',
      quantity: 1,
      unitPrice: 2400,
      discount: 0,
      total: 2400,
      lensDetail: null,
      warrantyMonths: null,
    },
  ],
  payments: [
    {
      id: 9,
      method: 'cash',
      amount: 1000,
      reference: null,
      cashSessionId: 1,
      createdAt: '2026-12-01T18:05:00.000Z',
      voidedAt: null,
      receivedBy: { id: 1, name: 'Ana' },
    },
  ],
  labOrders: [],
  invoice: null,
  reservation: null,
};

async function render(element: React.ReactElement) {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(element);
  });
  return renderer;
}

type Node = ReactTestRenderer.ReactTestRendererJSON | string;

function collect(node: Node | Node[] | null): string {
  if (node === null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(collect).join(' ');
  return collect(node.children ?? null);
}

const text = (renderer: ReactTestRenderer.ReactTestRenderer) => collect(renderer.toJSON());
afterEach(() => jest.clearAllMocks());

test('la lista de ventas pinta folio, paciente y saldo', async () => {
  mocked.sales.mockResolvedValue({ items: [summary], total: 1, page: 1, limit: 20 });
  const renderer = await render(<SalesPage />);
  const screen = text(renderer);
  expect(screen).toContain('V-000007');
  expect(screen).toContain('Lucía Pérez');
  expect(screen).toContain(t('sales.status.open'));
  await ReactTestRenderer.act(async () => renderer.unmount());
});

test('la lista de ventas sin datos muestra el vacío', async () => {
  mocked.sales.mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
  const renderer = await render(<SalesPage />);
  expect(text(renderer)).toContain(t('sales.list.empty'));
  await ReactTestRenderer.act(async () => renderer.unmount());
});

test('la lista de ventas muestra el error del API', async () => {
  mocked.sales.mockRejectedValue(new Error('Sin conexión'));
  const renderer = await render(<SalesPage />);
  expect(text(renderer)).toContain(t('common.errors.unexpected'));
  await ReactTestRenderer.act(async () => renderer.unmount());
});

test('el detalle de venta pinta partidas, receta, pagos y acciones', async () => {
  mocked.sale.mockResolvedValue(detail);
  const renderer = await render(<SalePage />);
  const screen = text(renderer);
  expect(screen).toContain('Armazón Aviador');
  expect(screen).toContain(t('sales.detail.rx'));
  expect(screen).toContain(t('sales.methods.cash'));
  expect(screen).toContain(t('sales.detail.actions.pay'));
  expect(screen).toContain('Entrega el viernes');
  await ReactTestRenderer.act(async () => renderer.unmount());
});

test('el detalle de venta muestra el error cuando no existe', async () => {
  mocked.sale.mockRejectedValue(new Error('No encontrada'));
  const renderer = await render(<SalePage />);
  expect(text(renderer)).toContain(t('common.errors.unexpected'));
  await ReactTestRenderer.act(async () => renderer.unmount());
});

test('el punto de venta abre con sus secciones y el total', async () => {
  const renderer = await render(<NewSalePage />);
  const screen = text(renderer);
  expect(screen).toContain(t('sales.pos.title'));
  expect(screen).toContain(t('sales.pos.patient.title'));
  expect(screen).toContain(t('sales.pos.items.title'));
  expect(screen).toContain(t('sales.pos.actions.total'));
  await ReactTestRenderer.act(async () => renderer.unmount());
});

describe('receta a mano en el punto de venta', () => {
  const press = (
    renderer: ReactTestRenderer.ReactTestRenderer,
    label: string | RegExp
  ): Promise<void> => {
    const node = renderer.root.find(
      (candidate) =>
        typeof candidate.props.onPress === 'function' &&
        typeof candidate.props.accessibilityLabel === 'string' &&
        (typeof label === 'string'
          ? candidate.props.accessibilityLabel === label
          : label.test(candidate.props.accessibilityLabel))
    );
    return ReactTestRenderer.act(async () => node.props.onPress());
  };

  const prepare = async () => {
    const renderer = await render(<NewSalePage />);
    await press(renderer, 'agregar-partida');
    await press(renderer, new RegExp(`^${t('sales.pos.rx.title')}`));
    await press(renderer, t('sales.pos.rx.add'));
    await press(renderer, 'capturar-receta');
    return renderer;
  };

  it('no deja cobrar sin el archivo de la receta firmada', async () => {
    const renderer = await prepare();
    expect(text(renderer)).toContain(t('sales.pos.rx.fileRequired'));
    await press(renderer, t('sales.pos.actions.saveOpen'));
    expect(mocked.createSale).not.toHaveBeenCalled();
    const screen = text(renderer);
    expect(screen).toContain(t('sales.pos.problems.rxFile'));
    expect(screen).toContain(t('sales.pos.rx.fileMissing'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('cobra con el archivo adjunto y lo manda en la venta', async () => {
    mocked.uploadFile.mockResolvedValue({
      id: 'file-1',
      name: 'receta.jpg',
      mime: 'image/jpeg',
      size: 3,
    });
    mocked.createSale.mockResolvedValue({ ...detail, id: 31, folio: 'V-000031' });
    const renderer = await prepare();
    await press(renderer, t('sales.rxFile.choose'));
    expect(mocked.uploadFile).toHaveBeenCalledWith(expect.stringMatching(/\.jpg$/), 'AAAA');
    expect(text(renderer)).toContain('receta.jpg');
    await press(renderer, t('sales.pos.actions.saveOpen'));
    expect(mocked.createSale).toHaveBeenCalledTimes(1);
    expect(mocked.createSale.mock.calls[0][0]).toMatchObject({
      status: 'sale',
      prescriptionFileId: 'file-1',
    });
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('guarda la cotización sin el archivo', async () => {
    mocked.createSale.mockResolvedValue({ ...detail, id: 32, folio: 'C-000032' });
    const renderer = await prepare();
    await press(renderer, t('sales.pos.actions.saveQuote'));
    expect(mocked.createSale.mock.calls[0][0]).toMatchObject({ status: 'quote' });
    expect(mocked.createSale.mock.calls[0][0]).not.toHaveProperty('prescriptionFileId');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

test('la caja cerrada pide el fondo para abrirla', async () => {
  mocked.currentCash.mockResolvedValue(null);
  mocked.cashSessions.mockResolvedValue({ items: [], total: 0, page: 1, limit: 10 });
  const renderer = await render(<CashPage />);
  const screen = text(renderer);
  expect(screen).toContain(t('cash.closed.title'));
  expect(screen).toContain(t('cash.history.empty'));
  await ReactTestRenderer.act(async () => renderer.unmount());
});
