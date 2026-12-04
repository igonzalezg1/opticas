import { createNavigationContainerRef, NavigatorScreenParams } from '@react-navigation/native';
import { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { ReactNode } from 'react';
import type { CatalogParamList } from '../../pages/catalog.routes';
import type { ClinicParamList } from '../../pages/clinic.routes';
import type { MoneyParamList } from '../../pages/money.routes';

/**
 * Cómo agregar pantallas de un área: en `pages/<área>.routes.tsx` (clinic, catalog o money)
 * declara sus parámetros en el tipo `<Área>ParamList` y agrégalas a la lista que exporta:
 *
 *   export type ClinicParamList = { PatientRecord: { id: number } };
 *   export const clinicScreens: AppScreen[] = [{ name: 'PatientRecord', getComponent: () => RecordPage }];
 *
 * `getComponent` deja que Metro (inline requires) evalúe el módulo de la pantalla hasta que se abre
 * por primera vez, no al arrancar la app.
 *
 * `app.routes.tsx` registra esas listas y este archivo combina los tipos, así que ningún área
 * toca archivos de otra. Una pantalla cuyo nombre es una sección con `tab: true` de
 * `core/utils/sections.ts` va en la barra inferior; las demás van en la pila.
 */
export interface AppScreen {
  name: keyof ScreenParamList;
  getComponent: () => (props: never) => ReactNode;
  options?: NativeStackNavigationOptions;
}

/** Sin sesión solo existen estas pantallas. */
export type AuthParamList = {
  /** `email`: lo regresa la recuperación para llenar el campo. */
  Login: { email?: string } | undefined;
  ForgotPassword: { email?: string } | undefined;
  Register: undefined;
  /** `pendingApproval`: se unió a una óptica y, tras verificar, espera la aprobación. */
  VerifyEmail: { email: string; pendingApproval?: boolean };
};

/** Cuenta, plan y configuración de la óptica. */
export type SettingsParamList = {
  Account: undefined;
  Billing: undefined;
  OpticaProfile: undefined;
  Branches: undefined;
  Staff: undefined;
  Notifications: undefined;
};

export type ScreenParamList = AuthParamList &
  SettingsParamList &
  ClinicParamList &
  CatalogParamList &
  MoneyParamList;

/** Secciones de la barra inferior (`tab: true` en `SECTIONS`); «Más» va siempre al final. */
export type TabScreenName = 'Today' | 'Reservations' | 'Sales' | 'Patients';

export type TabParamList = Pick<ScreenParamList, TabScreenName> & { More: undefined };

/**
 * Sin sesión solo existe el acceso; con sesión, las pantallas de la óptica. React Navigation
 * cambia de una pila a otra cuando cambia la sesión, sin navegar a mano.
 */
export type RootStackParamList = ScreenParamList & {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  More: undefined;
};

/** Pantallas que se abren sin parámetros obligatorios, como las secciones del sistema. */
export type SectionScreen = Exclude<
  {
    [K in keyof ScreenParamList]: undefined extends ScreenParamList[K] ? K : never;
  }[keyof ScreenParamList],
  'Notifications'
>;

/** Pantalla de cada sección de `SECTIONS`, por su `label`. */
export const SECTION_SCREENS: Record<string, SectionScreen> = {
  today: 'Today',
  reservations: 'Reservations',
  sales: 'Sales',
  patients: 'Patients',
  agenda: 'Agenda',
  lab: 'Lab',
  inventory: 'Inventory',
  followUps: 'FollowUps',
  cash: 'Cash',
  invoices: 'Invoices',
  reports: 'Reports',
  opticaProfile: 'OpticaProfile',
  branches: 'Branches',
  staff: 'Staff',
  billing: 'Billing',
  account: 'Account',
};

/** Permite navegar desde los servicios, que viven fuera de las pantallas. */
export const navigationRef = createNavigationContainerRef<RootStackParamList>();

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
