import { addressLine } from './mexico';
import { sealUrl } from './url-seal';
import { PRODUCT_GENDERS, PRODUCT_KINDS } from '../models/catalog';
import {
  AvailabilityStatus,
  CatalogFilters,
  CatalogQuery,
  ChatMessage,
  ProductBranchAvailability,
  ProductSort,
  PublicBranch,
  PublicProduct,
  PublicReservation,
  ReservationStatus,
} from '../models/portal';

const STATE_TIMEZONES: Record<string, string> = {
  BCN: 'America/Tijuana',
  BCS: 'America/Mazatlan',
  CAM: 'America/Merida',
  CHH: 'America/Chihuahua',
  COA: 'America/Monterrey',
  DUR: 'America/Monterrey',
  NAY: 'America/Mazatlan',
  NLE: 'America/Monterrey',
  ROO: 'America/Cancun',
  SIN: 'America/Mazatlan',
  SON: 'America/Hermosillo',
  TAM: 'America/Monterrey',
  YUC: 'America/Merida',
};

/** Zona horaria más común del estado; la sucursal pública no manda la suya. */
export function stateTimezone(code: string | null | undefined): string {
  return (code && STATE_TIMEZONES[code]) || 'America/Mexico_City';
}

const SORTS: ProductSort[] = ['recent', 'price_asc', 'price_desc'];

export const emptyFilters = (): CatalogFilters => ({
  q: '',
  kind: '',
  brand: '',
  gender: '',
  state: '',
  city: '',
  branchId: null,
  minPrice: null,
  maxPrice: null,
  tryOn: false,
  sort: 'recent',
});

function amount(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/** Filtros del catálogo a partir de los parámetros de la URL; lo inválido se ignora. */
export function filtersFromParams(get: (key: string) => string | null): CatalogFilters {
  const kind = get('kind');
  const gender = get('gender');
  const sort = get('sort');
  const branchId = Number(get('branchId'));
  return {
    q: (get('q') ?? '').trim(),
    kind: PRODUCT_KINDS.find((item) => item === kind) ?? '',
    brand: (get('brand') ?? '').trim(),
    gender: PRODUCT_GENDERS.find((item) => item === gender) ?? '',
    state: get('state') ?? '',
    city: get('city') ?? '',
    branchId: Number.isInteger(branchId) && branchId > 0 ? branchId : null,
    minPrice: amount(get('minPrice')),
    maxPrice: amount(get('maxPrice')),
    tryOn: get('tryOn') === '1',
    sort: SORTS.find((item) => item === sort) ?? 'recent',
  };
}

/** Parámetros de la URL; los vacíos van como `null` para que el router los quite. */
export function filtersToParams(filters: CatalogFilters): Record<string, string | null> {
  return {
    q: filters.q.trim() || null,
    kind: filters.kind || null,
    brand: filters.brand.trim() || null,
    gender: filters.gender || null,
    state: filters.state || null,
    city: filters.state ? filters.city || null : null,
    branchId: filters.branchId ? String(filters.branchId) : null,
    minPrice: filters.minPrice === null ? null : String(filters.minPrice),
    maxPrice: filters.maxPrice === null ? null : String(filters.maxPrice),
    tryOn: filters.tryOn ? '1' : null,
    sort: filters.sort === 'recent' ? null : filters.sort,
  };
}

export function filtersToQuery(filters: CatalogFilters): CatalogQuery {
  return {
    q: filters.q || undefined,
    kind: filters.kind || undefined,
    brand: filters.brand || undefined,
    gender: filters.gender || undefined,
    state: filters.state || undefined,
    city: filters.city || undefined,
    branchId: filters.branchId ?? undefined,
    minPrice: filters.minPrice ?? undefined,
    maxPrice: filters.maxPrice ?? undefined,
    tryOn: filters.tryOn || undefined,
    sort: filters.sort,
  };
}

export function activeFilterCount(filters: CatalogFilters): number {
  return [
    filters.kind,
    filters.brand,
    filters.gender,
    filters.state,
    filters.city,
    filters.branchId,
    filters.minPrice,
    filters.maxPrice,
    filters.tryOn || null,
  ].filter((value) => value !== '' && value !== null).length;
}

/** La mejor disponibilidad entre las sucursales del producto. */
export function productAvailability(product: PublicProduct): AvailabilityStatus {
  const statuses = product.availability.map((item) => item.status);
  if (statuses.includes('available')) return 'available';
  if (statuses.includes('low')) return 'low';
  return 'out';
}

export function branchesWithStock(product: PublicProduct): PublicProduct['availability'] {
  return product.availability.filter((item) => item.status !== 'out');
}

export type StockLabelKey = 'out' | 'last' | 'left' | 'count' | 'plain';

export interface StockLabel {
  key: StockLabelKey;
  count: number | null;
}

/** Cómo decir cuántas piezas hay; sin cantidad (producto sin existencias) cae en el estado. */
export function stockLabel(status: AvailabilityStatus, available: number | null): StockLabel {
  if (status === 'out' || available === 0) return { key: 'out', count: null };
  if (available === null) return { key: 'plain', count: null };
  if (available === 1) return { key: 'last', count: 1 };
  if (status === 'low') return { key: 'left', count: available };
  return { key: 'count', count: available };
}

export function productStockLabel(product: PublicProduct): StockLabel {
  return stockLabel(productAvailability(product), product.totalAvailable);
}

export function branchStockLabel(item: ProductBranchAvailability): StockLabel {
  return stockLabel(item.status, item.available);
}

export function productTitle(product: {
  brand: string | null;
  model: string | null;
  name: string;
}) {
  const line = [product.brand, product.model].filter(Boolean).join(' ');
  return line || product.name;
}

export function cityLine(branches: PublicBranch[]): string {
  const cities = [...new Set(branches.map((branch) => branch.city).filter(Boolean))];
  if (cities.length === 0) return '';
  return cities.length > 2 ? `${cities.slice(0, 2).join(', ')}…` : cities.join(', ');
}

/** Enlace a un mapa: con coordenadas si las hay, si no con el domicilio. */
export function mapsLink(
  branch: Pick<
    PublicBranch,
    'latitude' | 'longitude' | 'street' | 'neighborhood' | 'city' | 'postalCode' | 'name'
  >,
): string | null {
  if (branch.latitude !== null && branch.longitude !== null) {
    return `https://www.google.com/maps/search/?api=1&query=${branch.latitude},${branch.longitude}`;
  }
  const place = [branch.street, branch.neighborhood, branch.city, branch.postalCode]
    .filter(Boolean)
    .join(', ');
  return place
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`
    : null;
}

export const ACTIVE_RESERVATION: ReservationStatus[] = ['pending', 'confirmed'];

export const isActiveReservation = (status: ReservationStatus) =>
  ACTIVE_RESERVATION.includes(status);

export interface TimeLeft {
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  totalMinutes: number;
}

export function timeLeft(expiresAt: string, now: number): TimeLeft {
  const totalMinutes = Math.floor((new Date(expiresAt).getTime() - now) / 60_000);
  if (totalMinutes <= 0) return { expired: true, days: 0, hours: 0, minutes: 0, totalMinutes: 0 };
  return {
    expired: false,
    days: Math.floor(totalMinutes / 1440),
    hours: Math.floor((totalMinutes % 1440) / 60),
    minutes: totalMinutes % 60,
    totalMinutes,
  };
}

export function reservationDeadline(hours: number, now: number): Date {
  return new Date(now + hours * 3_600_000);
}

export const isValidCode = (code: string) => /^\d{6}$/.test(code);

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

/** "jueves 3 de diciembre, 6:30 p.m." en la zona horaria que se indique. */
export function deadlineText(date: Date | string, timeZone: string): string {
  const value = typeof date === 'string' ? new Date(date) : date;
  const options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  };
  try {
    return new Intl.DateTimeFormat('es-MX', { ...options, timeZone }).format(value);
  } catch {
    return new Intl.DateTimeFormat('es-MX', options).format(value);
  }
}

const STATE_NAMES: Record<string, string> = {
  AGU: 'Aguascalientes',
  BCN: 'Baja California',
  BCS: 'Baja California Sur',
  CAM: 'Campeche',
  CHP: 'Chiapas',
  CHH: 'Chihuahua',
  CMX: 'Ciudad de México',
  COA: 'Coahuila',
  COL: 'Colima',
  DUR: 'Durango',
  GUA: 'Guanajuato',
  GRO: 'Guerrero',
  HID: 'Hidalgo',
  JAL: 'Jalisco',
  MEX: 'Estado de México',
  MIC: 'Michoacán',
  MOR: 'Morelos',
  NAY: 'Nayarit',
  NLE: 'Nuevo León',
  OAX: 'Oaxaca',
  PUE: 'Puebla',
  QUE: 'Querétaro',
  ROO: 'Quintana Roo',
  SLP: 'San Luis Potosí',
  SIN: 'Sinaloa',
  SON: 'Sonora',
  TAB: 'Tabasco',
  TAM: 'Tamaulipas',
  TLA: 'Tlaxcala',
  VER: 'Veracruz',
  YUC: 'Yucatán',
  ZAC: 'Zacatecas',
};

/** Domicilio de una sucursal con el nombre del estado en lugar de su código. */
export function branchAddress(
  branch: Pick<PublicBranch, 'street' | 'neighborhood' | 'city' | 'state' | 'postalCode'>,
): string {
  return addressLine({
    ...branch,
    state: branch.state ? (STATE_NAMES[branch.state] ?? branch.state) : null,
  });
}

const AUTH_PATHS = ['/cuenta/entrar', '/cuenta/registro', '/cuenta/verificar', '/cuenta/recuperar'];

export const DEFAULT_CUSTOMER_URL = '/mis-apartados';

/** Solo rutas internas del portal; el panel, la consola y las pantallas de acceso no cuentan. */
export function safeCustomerReturnUrl(url: string | null | undefined): string {
  if (!url || !url.startsWith('/') || url.startsWith('//') || url.includes('\\')) {
    return DEFAULT_CUSTOMER_URL;
  }
  const path = url.split(/[?#]/)[0];
  const blocked = ['/panel', '/admin', ...AUTH_PATHS];
  if (blocked.some((item) => path === item || path.startsWith(`${item}/`))) {
    return DEFAULT_CUSTOMER_URL;
  }
  return url;
}

/** Dirección del lente que pide reabrir la hoja de apartar al volver de entrar. */
export function reserveReturnUrl(productId: number): string {
  return sealUrl(`/lentes/${productId}?apartar=1`);
}

export function sumUnread(reservations: Pick<PublicReservation, 'unreadMessages'>[]): number {
  return reservations.reduce((total, item) => total + item.unreadMessages, 0);
}

export function lastMessageId(messages: ChatMessage[]): number {
  return messages.reduce((last, item) => (item.id > last ? item.id : last), 0);
}

/** Junta mensajes nuevos con los que ya había, sin repetir ids y en orden. */
export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map<number, ChatMessage>();
  for (const item of [...current, ...incoming]) byId.set(item.id, item);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

function localDate(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** Días (`YYYY-MM-DD`) en que se puede pasar: de hoy al día del vencimiento, en la zona de la sucursal. */
export function pickupDays(now: number, expiresAt: string, timeZone: string): string[] {
  const first = localDate(new Date(now), timeZone);
  const last = localDate(new Date(expiresAt), timeZone);
  const days: string[] = [];
  for (let day = first; day <= last && days.length < 31; day = addDays(day, 1)) days.push(day);
  return days;
}

/** "mié 3 dic" de un `YYYY-MM-DD`. */
export function pickupDayLabel(date: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(/\./g, '');
}

/** Hora de un mensaje: hoy solo la hora; antes, con el día. */
export function messageTime(iso: string, now: number, timeZone: string): string {
  const date = new Date(iso);
  const sameDay = localDate(date, timeZone) === localDate(new Date(now), timeZone);
  const options: Intl.DateTimeFormatOptions = sameDay
    ? { hour: 'numeric', minute: '2-digit' }
    : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' };
  try {
    return new Intl.DateTimeFormat('es-MX', { ...options, timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat('es-MX', options).format(date);
  }
}
