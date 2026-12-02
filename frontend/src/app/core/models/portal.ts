import { ProductGender, ProductImage, ProductKind } from './catalog';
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
  reservable: boolean;
  optica: { slug: string; name: string };
  availability: { branchId: number; branchName: string; status: AvailabilityStatus }[];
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
  branch: PublicBranch;
}

export interface PhoneCodeResponse {
  sent: boolean;
  simulated: boolean;
}

export interface ReservePayload {
  phoneToken: string;
  productId: number;
  branchId: number;
  name: string;
  email?: string;
  note?: string;
  acceptPrivacy: true;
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

export interface StaffReservation {
  id: number;
  code: string;
  status: ReservationStatus;
  quantity: number;
  price: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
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
