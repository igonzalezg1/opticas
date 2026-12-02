import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CashSessionDetail,
  CashSessionQuery,
  CashSessionSummary,
  CommissionsReport,
  ConvertSalePayload,
  CreateInvoicePayload,
  CreateLabOrderPayload,
  CreateSalePayload,
  InventoryReport,
  InvoiceCatalogs,
  InvoiceDetail,
  InvoiceListQuery,
  InvoiceSummary,
  LabBoard,
  LabListQuery,
  LabOrderDetail,
  LabOrderStatus,
  LabOrderSummary,
  LabReport,
  PatientExam,
  PatientOption,
  PaymentPayload,
  ProductsReport,
  QuickPatientPayload,
  ReceivablesReport,
  ReportQuery,
  ReservationsReport,
  SaleDetail,
  SaleListQuery,
  SaleSummary,
  SalesGroupBy,
  SalesReport,
  StoredFileRef,
  StaffReservation,
  Ticket,
  UpdateLabOrderPayload,
} from '../models/money';
import { Page } from '../models/models';
import { ProductDetailView, ProductView } from '../models/catalog';
import { ApiClient, SESSION_KIND } from './api-client';

/** Ventas, laboratorio, caja, facturación y reportes. */
@Injectable({ providedIn: 'root' })
export class MoneyApi {
  private readonly client = inject(ApiClient);
  private readonly http = inject(HttpClient);

  readonly sales = (query: SaleListQuery = {}) =>
    this.client.get<Page<SaleSummary>>('/sales', { ...query });

  readonly sale = (id: number) => this.client.get<SaleDetail>(`/sales/${id}`);

  readonly saleTicket = (id: number) => this.client.get<Ticket>(`/sales/${id}/ticket`);

  readonly createSale = (payload: CreateSalePayload) =>
    this.client.post<SaleDetail>('/sales', payload);

  readonly convertSale = (id: number, payload: ConvertSalePayload) =>
    this.client.post<SaleDetail>(`/sales/${id}/convert`, payload);

  readonly addPayment = (id: number, payload: PaymentPayload) =>
    this.client.post<SaleDetail>(`/sales/${id}/payments`, payload);

  readonly voidPayment = (id: number, paymentId: number) =>
    this.client.post<SaleDetail>(`/sales/${id}/payments/${paymentId}/void`);

  readonly deliverSale = (id: number, force = false) =>
    this.client.post<SaleDetail>(`/sales/${id}/deliver`, force ? { force } : {});

  readonly cancelSale = (id: number, reason: string) =>
    this.client.post<SaleDetail>(`/sales/${id}/cancel`, { reason });

  readonly updateSaleNotes = (id: number, notes: string) =>
    this.client.patch<SaleDetail>(`/sales/${id}`, { notes });

  readonly updateSalePrescriptionFile = (id: number, prescriptionFileId: string | null) =>
    this.client.patch<SaleDetail>(`/sales/${id}`, { prescriptionFileId });

  readonly uploadFile = (name: string, data: string) =>
    this.client.post<StoredFileRef>('/files', { name, data });

  /** El archivo llega como binario; no pasa por `ApiClient`, que siempre espera JSON. */
  readonly fileBlob = (id: string) =>
    firstValueFrom(
      this.http.get(`${environment.apiUrl}/files/${encodeURIComponent(id)}`, {
        responseType: 'blob',
        context: new HttpContext().set(SESSION_KIND, 'panel'),
      }),
    );

  readonly reservation = (id: number) => this.client.get<StaffReservation>(`/reservations/${id}`);

  readonly patients = (q: string, limit = 8) =>
    this.client.get<Page<PatientOption>>('/patients', { q, limit });

  readonly patient = (id: number) => this.client.get<PatientOption>(`/patients/${id}`);

  readonly createPatient = (payload: QuickPatientPayload) =>
    this.client.post<PatientOption>('/patients', payload);

  readonly patientExams = (patientId: number) =>
    this.client.get<PatientExam[]>(`/patients/${patientId}/exams`);

  readonly labOrders = (query: LabListQuery = {}) =>
    this.client.get<Page<LabOrderSummary>>('/lab-orders', { ...query });

  readonly labBoard = (branchId?: number) =>
    this.client.get<LabBoard>('/lab-orders/board', { branchId });

  readonly labOrder = (id: number) => this.client.get<LabOrderDetail>(`/lab-orders/${id}`);

  readonly createLabOrder = (payload: CreateLabOrderPayload) =>
    this.client.post<LabOrderDetail>('/lab-orders', payload);

  readonly updateLabOrder = (id: number, payload: UpdateLabOrderPayload) =>
    this.client.patch<LabOrderDetail>(`/lab-orders/${id}`, payload);

  readonly changeLabStatus = (id: number, status: LabOrderStatus, note?: string) =>
    this.client.post<LabOrderDetail>(`/lab-orders/${id}/status`, { status, note });

  readonly currentCash = (branchId?: number) =>
    this.client.get<CashSessionDetail | null>('/cash/current', { branchId });

  readonly openCash = (body: { branchId?: number; openingAmount: number }) =>
    this.client.post<CashSessionDetail>('/cash/open', body);

  readonly addCashMovement = (body: {
    branchId?: number;
    type: 'in' | 'out';
    amount: number;
    reason: string;
  }) => this.client.post<CashSessionDetail>('/cash/movements', body);

  readonly closeCash = (body: { branchId?: number; countedAmount: number; notes?: string }) =>
    this.client.post<CashSessionDetail>('/cash/close', body);

  readonly cashSessions = (query: CashSessionQuery = {}) =>
    this.client.get<Page<CashSessionSummary>>('/cash/sessions', { ...query });

  readonly cashSession = (id: number) => this.client.get<CashSessionDetail>(`/cash/sessions/${id}`);

  readonly invoiceCatalogs = () => this.client.get<InvoiceCatalogs>('/invoices/catalogs');

  readonly invoices = (query: InvoiceListQuery = {}) =>
    this.client.get<Page<InvoiceSummary>>('/invoices', { ...query });

  readonly invoice = (id: number) => this.client.get<InvoiceDetail>(`/invoices/${id}`);

  readonly createInvoice = (payload: CreateInvoicePayload) =>
    this.client.post<InvoiceDetail>('/invoices', payload);

  readonly cancelInvoice = (id: number, reason: string) =>
    this.client.post<InvoiceDetail>(`/invoices/${id}/cancel`, { reason });

  readonly salesReport = (query: ReportQuery, groupBy: SalesGroupBy) =>
    this.client.get<SalesReport>('/reports/sales', { ...query, groupBy });

  readonly productsReport = (query: ReportQuery, limit = 10) =>
    this.client.get<ProductsReport>('/reports/products', { ...query, limit });

  readonly commissionsReport = (query: ReportQuery) =>
    this.client.get<CommissionsReport>('/reports/commissions', { ...query });

  readonly receivablesReport = (query: ReportQuery) =>
    this.client.get<ReceivablesReport>('/reports/receivables', { ...query });

  readonly labReport = (query: ReportQuery) =>
    this.client.get<LabReport>('/reports/lab', { ...query });

  readonly reservationsReport = (query: ReportQuery) =>
    this.client.get<ReservationsReport>('/reports/reservations', { ...query });

  readonly inventoryReport = (branchId?: number) =>
    this.client.get<InventoryReport>('/reports/inventory', { branchId });

  readonly product = (id: number, branchId?: number) =>
    this.client.get<ProductDetailView>(`/products/${id}`, { branchId });

  readonly lookupProduct = (code: string, branchId?: number) =>
    this.client.get<ProductView>('/products/lookup', { code, branchId });

  readonly searchProducts = (q: string, branchId?: number, limit = 8) =>
    this.client.get<Page<ProductView>>('/products', { q, branchId, limit });
}
