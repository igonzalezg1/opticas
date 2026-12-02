import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { t } from '../src/app/core/i18n/i18n';
import { ApiError } from '../src/app/core/services/api-error';
import { AgendaPage } from '../src/app/pages/agenda/agenda';
import { PatientsPage } from '../src/app/pages/patients/patients';
import { TodayPage } from '../src/app/pages/today/today';
import { emptyPrescription } from '../src/app/core/utils/prescription';
import { ExamRxInput } from '../src/app/shared/components/exam-rx-input/exam-rx-input';

jest.mock('../src/app/core/services/realtime', () => require('../test-support/fake-realtime'));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default
);
jest.mock('@react-navigation/native', () => ({
  createNavigationContainerRef: () => ({}),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() }),
  useRoute: () => ({ params: {} }),
  useIsFocused: () => true,
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, []),
}));
jest.mock('../src/app/core/services/auth', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      name: 'Ana Ruiz',
      role: 'owner',
      branchId: null,
      optica: { id: 1, name: 'Óptica Centro' },
    },
  }),
}));
jest.mock('../src/app/core/services/toast', () => ({
  useToasts: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }),
}));
jest.mock('../src/app/core/services/api', () => ({
  api: {
    branches: jest.fn(() =>
      Promise.resolve([
        { id: 1, name: 'Centro', active: true, timezone: 'America/Mexico_City' },
        { id: 2, name: 'Norte', active: true, timezone: 'America/Tijuana' },
      ])
    ),
    staffOptions: jest.fn(() =>
      Promise.resolve([{ id: 1, name: 'Ana Ruiz', role: 'owner', branchId: null }])
    ),
  },
}));
jest.mock('../src/app/core/services/clinic-api', () => ({
  clinicApi: {
    dashboard: jest.fn(),
    patients: jest.fn(),
    appointments: jest.fn(),
  },
}));

const { clinicApi } = jest.requireMock('../src/app/core/services/clinic-api');

const page = <T,>(items: T[]) => ({ items, total: items.length, page: 1, limit: 20 });

const inOneHour = new Date(Date.now() + 3_600_000).toISOString();
const inTwoHours = new Date(Date.now() + 7_200_000).toISOString();

const dashboard = {
  date: '2026-12-01',
  timezone: 'America/Mexico_City',
  branch: { id: 1, name: 'Centro' },
  appointments: {
    count: 12,
    items: [
      {
        id: 5,
        startsAt: inOneHour,
        endsAt: inTwoHours,
        type: 'exam',
        status: 'confirmed',
        patientName: 'Laura Pérez',
      },
    ],
  },
  sales: { count: 3, collected: 4500 },
  reservationsToConfirm: 2,
  lab: { ready: 1, overdue: 2 },
  followUps: { today: 4, overdue: 0 },
  restock: { count: 0, items: [] },
  cash: { open: false, openedAt: null },
};

const patient = {
  id: 7,
  fullName: 'Marco Díaz',
  phone: '3312345678',
  email: 'marco@correo.mx',
  age: 41,
  isProspect: true,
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

describe('inicio', () => {
  it('pinta lo que requiere atención, las citas y las ventas del día', async () => {
    clinicApi.dashboard.mockResolvedValue(dashboard);
    const renderer = await render(<TodayPage />);
    const screen = text(renderer);
    expect(screen).toContain(t('today.attention.title'));
    expect(screen).toContain('trabajos atrasados');
    expect(screen).toContain('apartados por confirmar');
    expect(screen).toContain(t('today.attention.cashClosed'));
    expect(screen).toContain('Laura Pérez');
    expect(screen).toContain(t('today.appointments.next'));
    expect(screen).toContain('y 11 citas más en la agenda');
    expect(screen).toContain('3');
    expect(screen).toContain(t('today.sales.collected'));
    expect(clinicApi.dashboard).toHaveBeenCalledWith(1);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('avisa que todo está al día cuando no hay pendientes', async () => {
    clinicApi.dashboard.mockResolvedValue({
      ...dashboard,
      appointments: { count: 0, items: [] },
      sales: { count: 0, collected: 0 },
      reservationsToConfirm: 0,
      lab: { ready: 0, overdue: 0 },
      followUps: { today: 0, overdue: 0 },
      cash: { open: true, openedAt: inOneHour },
    });
    const renderer = await render(<TodayPage />);
    const screen = text(renderer);
    expect(screen).toContain(t('today.attention.allClear'));
    expect(screen).toContain(t('today.appointments.empty'));
    expect(screen).toContain(t('today.sales.none'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('muestra el error del API con el botón de reintentar', async () => {
    clinicApi.dashboard.mockRejectedValue(new ApiError(500, { message: 'Falló el servidor' }));
    const renderer = await render(<TodayPage />);
    const screen = text(renderer);
    expect(screen).toContain('Falló el servidor');
    expect(screen).toContain(t('today.retry'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('pacientes', () => {
  it('pinta la lista con teléfono, edad y prospecto', async () => {
    clinicApi.patients.mockResolvedValue(page([patient]));
    const renderer = await render(<PatientsPage />);
    const screen = text(renderer);
    expect(screen).toContain('Marco Díaz');
    expect(screen).toContain('33 1234 5678');
    expect(screen).toContain('41 años');
    expect(screen).toContain(t('patients.prospect'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('muestra el estado vacío', async () => {
    clinicApi.patients.mockResolvedValue(page([]));
    const renderer = await render(<PatientsPage />);
    expect(text(renderer)).toContain(t('patients.empty.title'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('muestra el error del API', async () => {
    clinicApi.patients.mockRejectedValue(new ApiError(500, { message: 'Sin conexión' }));
    const renderer = await render(<PatientsPage />);
    expect(text(renderer)).toContain('Sin conexión');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('agenda', () => {
  const list = (items: unknown[]) => ({
    branchId: 1,
    timezone: 'America/Mexico_City',
    from: '2026-11-30',
    to: '2026-12-06',
    items,
  });

  it('pinta las citas del día con su estado y la acción siguiente', async () => {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Mexico_City',
    }).format(new Date());
    clinicApi.appointments.mockResolvedValue(
      list([
        {
          id: 9,
          branchId: 1,
          patient: { id: 7, fullName: 'Marco Díaz', phone: '3312345678' },
          customerName: null,
          customerPhone: null,
          optometrist: { id: 1, name: 'Ana Ruiz' },
          startsAt: `${today}T18:00:00.000Z`,
          endsAt: `${today}T18:30:00.000Z`,
          type: 'exam',
          status: 'scheduled',
          notes: null,
          reservationId: null,
          reminderSentAt: null,
          createdAt: inOneHour,
        },
      ])
    );
    const renderer = await render(<AgendaPage />);
    const screen = text(renderer);
    expect(screen).toContain('Marco Díaz');
    expect(screen).toContain(t('agenda.status.scheduled'));
    expect(screen).toContain(t('agenda.statusAction.confirmed'));
    expect(clinicApi.appointments).toHaveBeenCalledWith(
      expect.objectContaining({ branchId: 1, optometristId: undefined })
    );
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('muestra el estado vacío del día', async () => {
    clinicApi.appointments.mockResolvedValue(list([]));
    const renderer = await render(<AgendaPage />);
    expect(text(renderer)).toContain(t('agenda.empty.day'));
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('muestra el error del API', async () => {
    clinicApi.appointments.mockRejectedValue(new ApiError(500, { message: 'Agenda caída' }));
    const renderer = await render(<AgendaPage />);
    expect(text(renderer)).toContain('Agenda caída');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('captura de graduación', () => {
  const press = async (
    renderer: ReactTestRenderer.ReactTestRenderer,
    label: string,
    handler = 'onPress'
  ) => {
    const node = renderer.root.find(
      (item) => item.props.accessibilityLabel === label && typeof item.props[handler] === 'function'
    );
    await ReactTestRenderer.act(async () => node.props[handler]());
  };

  it('sube y baja de 0.25 en 0.25 y cambia el signo', async () => {
    const onChange = jest.fn();
    const renderer = await render(<ExamRxInput value={emptyPrescription()} onChange={onChange} />);
    await press(renderer, t('exams.rx.stepUp', { field: 'Esfera OD' }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ od: expect.objectContaining({ sphere: 0.25 }) })
    );
    await press(renderer, t('exams.rx.stepDown', { field: 'Esfera OI' }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ os: expect.objectContaining({ sphere: -0.25 }) })
    );
    await press(renderer, t('exams.rx.stepUp', { field: 'Esfera OD' }), 'onLongPress');
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ od: expect.objectContaining({ sphere: 1.25 }) })
    );
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('avisa que el eje es obligatorio cuando hay cilindro', async () => {
    const rx = emptyPrescription();
    rx.od = { ...rx.od, sphere: -1, cylinder: -0.75 };
    const renderer = await render(<ExamRxInput value={rx} onChange={jest.fn()} />);
    expect(text(renderer)).toContain('el eje es obligatorio cuando hay cilindro');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});
