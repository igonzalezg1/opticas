import {
  CreateProductPayload,
  MovementQuery,
  MovementView,
  ProductDetailView,
  ProductListQuery,
  ProductPayload,
  ProductView,
  StockResult,
  TransferResult,
} from '../models/catalog';
import { Page } from '../models/models';
import { apiClient } from './api-client';

/** Productos, existencias y movimientos de inventario. */
export const catalogApi = {
  products: (query: ProductListQuery = {}) =>
    apiClient.get<Page<ProductView>>('/products', { ...query }),

  product: (id: number, branchId?: number) =>
    apiClient.get<ProductDetailView>(`/products/${id}`, { branchId }),

  lookupProduct: (code: string, branchId?: number) =>
    apiClient.get<ProductView>('/products/lookup', { code, branchId }),

  createProduct: (payload: CreateProductPayload) =>
    apiClient.post<ProductDetailView>('/products', payload),

  updateProduct: (id: number, payload: ProductPayload) =>
    apiClient.patch<ProductDetailView>(`/products/${id}`, payload),

  enterStock: (body: { productId: number; branchId?: number; quantity: number; note?: string }) =>
    apiClient.post<StockResult>('/inventory/entries', body),

  exitStock: (body: { productId: number; branchId?: number; quantity: number; note: string }) =>
    apiClient.post<StockResult>('/inventory/exits', body),

  countStock: (body: {
    productId: number;
    branchId?: number;
    quantity: number;
    minQuantity?: number;
    note?: string;
  }) => apiClient.post<StockResult>('/inventory/counts', body),

  transferStock: (body: {
    productId: number;
    fromBranchId: number;
    toBranchId: number;
    quantity: number;
    note?: string;
  }) => apiClient.post<TransferResult>('/inventory/transfers', body),

  movements: (query: MovementQuery = {}) =>
    apiClient.get<Page<MovementView>>('/inventory/movements', { ...query }),

  lowStock: (branchId?: number) =>
    apiClient.get<ProductView[]>('/inventory/low-stock', { branchId }),
};
