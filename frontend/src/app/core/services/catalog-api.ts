import { inject, Injectable } from '@angular/core';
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
import { ApiClient } from './api-client';

/** Productos, existencias y movimientos de inventario. */
@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly client = inject(ApiClient);

  readonly products = (query: ProductListQuery = {}) =>
    this.client.get<Page<ProductView>>('/products', { ...query });

  readonly product = (id: number, branchId?: number) =>
    this.client.get<ProductDetailView>(`/products/${id}`, { branchId });

  readonly lookupProduct = (code: string, branchId?: number) =>
    this.client.get<ProductView>('/products/lookup', { code, branchId });

  readonly createProduct = (payload: CreateProductPayload) =>
    this.client.post<ProductDetailView>('/products', payload);

  readonly updateProduct = (id: number, payload: ProductPayload) =>
    this.client.patch<ProductDetailView>(`/products/${id}`, payload);

  readonly enterStock = (body: {
    productId: number;
    branchId?: number;
    quantity: number;
    note?: string;
  }) => this.client.post<StockResult>('/inventory/entries', body);

  readonly exitStock = (body: {
    productId: number;
    branchId?: number;
    quantity: number;
    note: string;
  }) => this.client.post<StockResult>('/inventory/exits', body);

  readonly countStock = (body: {
    productId: number;
    branchId?: number;
    quantity: number;
    minQuantity?: number;
    note?: string;
  }) => this.client.post<StockResult>('/inventory/counts', body);

  readonly transferStock = (body: {
    productId: number;
    fromBranchId: number;
    toBranchId: number;
    quantity: number;
    note?: string;
  }) => this.client.post<TransferResult>('/inventory/transfers', body);

  readonly movements = (query: MovementQuery = {}) =>
    this.client.get<Page<MovementView>>('/inventory/movements', { ...query });

  readonly lowStock = (branchId?: number) =>
    this.client.get<ProductView[]>('/inventory/low-stock', { branchId });
}
