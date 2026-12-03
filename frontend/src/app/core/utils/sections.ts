import { UserRole } from '../models/models';
import { INVOICING_ENABLED } from './features';

export interface Section {
  /** Ruta en la web (`/panel/...`); en la app es el nombre de la pantalla. */
  path: string;
  /** Clave en `nav.panel`. */
  label: string;
  icon: string;
  group: 'main' | 'admin' | 'optica';
  /** Quién la ve; sin valor, todo el personal. */
  roles?: UserRole[];
  /** Va en la barra inferior del teléfono; las demás quedan en «Más». */
  tab?: boolean;
}

/**
 * Las secciones del sistema, en el orden en que se muestran. Es la misma lista en la web y en la
 * app (`mobile/src/app/core/utils/sections.ts`).
 */
export const SECTIONS: Section[] = [
  { path: '/panel', label: 'today', icon: 'home', group: 'main', tab: true },
  {
    path: '/panel/reservations',
    label: 'reservations',
    icon: 'inbox-arrow-down',
    group: 'main',
    tab: true,
  },
  { path: '/panel/sales', label: 'sales', icon: 'shopping-bag', group: 'main', tab: true },
  { path: '/panel/patients', label: 'patients', icon: 'users', group: 'main', tab: true },
  { path: '/panel/agenda', label: 'agenda', icon: 'calendar', group: 'main' },
  { path: '/panel/lab', label: 'lab', icon: 'beaker', group: 'main' },
  { path: '/panel/inventory', label: 'inventory', icon: 'cube', group: 'main' },
  { path: '/panel/follow-ups', label: 'followUps', icon: 'chat-bubble-left-right', group: 'main' },
  {
    path: '/panel/cash',
    label: 'cash',
    icon: 'banknotes',
    group: 'admin',
    roles: ['owner', 'cashier', 'seller'],
  },
  {
    path: '/panel/invoices',
    label: 'invoices',
    icon: 'document-text',
    group: 'admin',
    roles: ['owner', 'cashier'],
  },
  {
    path: '/panel/reports',
    label: 'reports',
    icon: 'chart-bar',
    group: 'admin',
    roles: ['owner', 'seller'],
  },
  {
    path: '/panel/settings/optica',
    label: 'opticaProfile',
    icon: 'building-storefront',
    group: 'optica',
    roles: ['owner'],
  },
  {
    path: '/panel/settings/branches',
    label: 'branches',
    icon: 'map-pin',
    group: 'optica',
    roles: ['owner'],
  },
  {
    path: '/panel/settings/staff',
    label: 'staff',
    icon: 'user-plus',
    group: 'optica',
    roles: ['owner'],
  },
  {
    path: '/panel/billing',
    label: 'billing',
    icon: 'credit-card',
    group: 'optica',
    roles: ['owner'],
  },
  { path: '/panel/account', label: 'account', icon: 'cog-6-tooth', group: 'optica' },
];

function isAvailable(section: Section): boolean {
  return INVOICING_ENABLED || section.label !== 'invoices';
}

export function sectionsFor(role: UserRole | undefined): Section[] {
  const sections = SECTIONS.filter(isAvailable);
  return sections.filter((section) => !section.roles || (role && section.roles.includes(role)));
}
