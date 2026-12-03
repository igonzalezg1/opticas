import { AppointmentStatus } from './clinic';
import { ProductGender, ProductImage, ProductKind, ProductTryOn } from './catalog';
import { Page } from './models';

export interface PublicBranch {
  id: number;
  name: string;
  city: string | null;
  /** Código del estado, p. ej. `JAL`. */
  state: string | null;
  street: string | null;
  neighborhood: string | null;
  postalCode: string | null;
  phone: string | null;
  whatsapp: string | null;
  hours: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface PublicOptica {
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  branches: PublicBranch[];
  productCount: number;
}

export interface PublicOpticaProfile extends PublicOptica {
  phone: string | null;
  whatsapp: string | null;
  contactEmail: string | null;
  website: string | null;
  reservationHours: number;
}

export interface PublicLocation {
  state: string;
  name: string;
  opticaCount: number;
  cities: string[];
}

export type AvailabilityStatus = 'available' | 'low' | 'out';

export interface PublicProduct {
  id: number;
  kind: ProductKind;
  name: string;
  brand: string | null;
  model: string | null;
  color: string | null;
  size: string | null;
  material: string | null;
  shape: string | null;
  gender: ProductGender | null;
  description: string | null;
  price: number;
  images: ProductImage[];
  tryOn: ProductTryOn;
  reservable: boolean;
  optica: { slug: string; name: string };
  availability: ProductBranchAvailability[];
  totalAvailable: number | null;
}

export interface ProductBranchAvailability {
  branchId: number;
  branchName: string;
  status: AvailabilityStatus;
  /** Piezas libres; `null` cuando el producto no lleva existencias. */
  available: number | null;
}

export type ProductSort = 'recent' | 'price_asc' | 'price_desc';

export interface CatalogFilters {
  q: string;
  kind: ProductKind | '';
  brand: string;
  gender: ProductGender | '';
  state: string;
  city: string;
  branchId: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  /** Solo lo que se puede probar con la cámara. */
  tryOn: boolean;
  sort: ProductSort;
}

export interface CatalogQuery {
  q?: string;
  kind?: ProductKind;
  brand?: string;
  gender?: ProductGender;
  state?: string;
  city?: string;
  branchId?: number;
  minPrice?: number;
  maxPrice?: number;
  tryOn?: boolean;
  sort?: ProductSort;
  page?: number;
  limit?: number;
}

export interface OpticaDirectoryQuery {
  q?: string;
  state?: string;
  city?: string;
  page?: number;
  limit?: number;
}

export type ReservationStatus =
  'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'expired' | 'fulfilled';

export const RESERVATION_STATUSES: ReservationStatus[] = [
  'pending',
  'confirmed',
  'rejected',
  'cancelled',
  'expired',
  'fulfilled',
];

export type PublicBranchWithZone = PublicBranch & { timezone: string };

export interface PublicReservation {
  code: string;
  status: ReservationStatus;
  quantity: number;
  price: number;
  customerName: string;
  note: string | null;
  expiresAt: string;
  confirmedAt: string | null;
  createdAt: string;
  product: {
    id: number;
    name: string;
    brand: string | null;
    model: string | null;
    images: ProductImage[];
  };
  optica: { slug: string; name: string };
  branch: PublicBranchWithZone;
  unreadMessages: number;
  lastMessage: LastChatMessage | null;
  appointment: PickupAppointment | null;
}

export interface ReservePayload {
  productId: number;
  branchId: number;
  note?: string;
  acceptPrivacy: true;
}

export interface PickupSlot {
  startsAt: string;
  /** Hora local de la sucursal, `HH:mm`. */
  time: string;
}

export interface PickupAvailability {
  branchId: number;
  timezone: string;
  date: string;
  durationMinutes: number;
  /** La sucursal no atiende ese día. */
  closed: boolean;
  slots: PickupSlot[];
}

export interface AccountChanges {
  name?: string;
  phone?: string | null;
  password?: string;
  currentPassword?: string;
}

export interface LeadPayload {
  opticaSlug: string;
  branchId?: number;
  productId?: number;
  name: string;
  phone: string;
  email?: string;
  message?: string;
  acceptPrivacy: true;
}

export type ChatSender = 'customer' | 'optica';

export interface ChatMessage {
  id: number;
  sender: ChatSender;
  senderName: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface LastChatMessage {
  sender: ChatSender;
  body: string;
  createdAt: string;
}

export interface PickupAppointment {
  id: number;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
}

export interface StaffReservation {
  id: number;
  code: string;
  status: ReservationStatus;
  quantity: number;
  price: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  customer: { userId: number | null; name: string; phone: string; email: string | null };
  unreadMessages: number;
  lastMessage: LastChatMessage | null;
  appointment: PickupAppointment | null;
  note: string | null;
  expiresAt: string;
  confirmedAt: string | null;
  resolvedAt: string | null;
  rejectReason: string | null;
  patientId: number | null;
  saleId: number | null;
  createdAt: string;
  product: {
    id: number;
    name: string;
    brand: string | null;
    model: string | null;
    sku: string | null;
    images: ProductImage[];
  };
  branch: { id: number; name: string };
}

export interface StaffReservationDetail extends StaffReservation {
  whatsappLink: string;
}

export interface ReservationListQuery {
  status?: ReservationStatus;
  branchId?: number;
  q?: string;
  page?: number;
  limit?: number;
}

export interface ReservationSummary {
  counts: Record<ReservationStatus, number>;
  expiringSoon: number;
  unreadMessages: number;
}

export type LeadStatus = 'new' | 'contacted' | 'closed';

export interface LeadView {
  id: number;
  status: LeadStatus;
  name: string;
  phone: string;
  email: string | null;
  message: string | null;
  patientId: number | null;
  branch: { id: number; name: string } | null;
  product: { id: number; name: string } | null;
  createdAt: string;
}

export type OpticaPage = Page<PublicOptica>;
