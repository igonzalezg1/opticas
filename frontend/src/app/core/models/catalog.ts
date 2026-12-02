import { Page } from './models';

export const PRODUCT_KINDS = [
  'frame',
  'sunglasses',
  'lens',
  'contact_lens',
  'accessory',
  'service',
] as const;
export type ProductKind = (typeof PRODUCT_KINDS)[number];

export const PRODUCT_GENDERS = ['women', 'men', 'unisex', 'kids'] as const;
export type ProductGender = (typeof PRODUCT_GENDERS)[number];

export const STOCK_MOVEMENT_TYPES = [
  'in',
  'out',
  'adjust',
  'transfer_in',
  'transfer_out',
  'sale',
  'return',
  'reserve',
  'release',
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export interface ProductImage {
  id: string;
  url: string;
}

export interface StockView {
  branchId: number;
  quantity: number;
  reserved: number;
  available: number;
  minQuantity: number;
}

export interface ProductView {
  id: number;
  kind: ProductKind;
  sku: string | null;
  barcode: string | null;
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
  /** Solo lo manda el API si quien pregunta es el dueño. */
  cost?: number | null;
  tracksStock: boolean;
  published: boolean;
  active: boolean;
  images: ProductImage[];
  stock: StockView;
  totalQuantity: number;
  totalAvailable: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductBranchStock extends StockView {
  branchName: string;
  active: boolean;
}

export interface ProductDetailView extends ProductView {
  branches: ProductBranchStock[];
}

export interface ProductListQuery {
  q?: string;
  kind?: ProductKind;
  published?: boolean;
  active?: boolean;
  branchId?: number;
  lowStock?: boolean;
  page?: number;
  limit?: number;
}

export interface ProductPayload {
  kind?: ProductKind;
  name?: string;
  price?: number;
  cost?: number;
  sku?: string;
  barcode?: string;
  brand?: string;
  model?: string;
  color?: string;
  size?: string;
  material?: string;
  shape?: string;
  gender?: ProductGender;
  description?: string;
  tracksStock?: boolean;
  published?: boolean;
  active?: boolean;
  imageIds?: string[];
}

export interface CreateProductPayload extends ProductPayload {
  kind: ProductKind;
  name: string;
  price: number;
  initialStock?: { branchId?: number; quantity: number; minQuantity?: number };
}

export interface StockResult {
  productId: number;
  branchId: number;
  quantity: number;
  reserved: number;
  available: number;
  minQuantity: number;
}

export interface TransferResult {
  refId: string;
  productId: number;
  quantity: number;
  from: StockResult;
  to: StockResult;
}

export interface MovementView {
  id: number;
  type: StockMovementType;
  quantity: number;
  note: string | null;
  refType: string | null;
  refId: string | null;
  branchId: number;
  product: { id: number; name: string; sku: string | null };
  user: { id: number; name: string } | null;
  createdAt: string;
}

export interface MovementQuery {
  productId?: number;
  branchId?: number;
  type?: StockMovementType;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export type ProductPage = Page<ProductView>;
