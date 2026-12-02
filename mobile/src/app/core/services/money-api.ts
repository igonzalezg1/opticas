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
  StaffReservation,
  StoredFileRef,
  Ticket,
  UpdateLabOrderPayload,
} from '../models/money';
import { Page } from '../models/models';
import { ProductDetailView, ProductView } from '../models/catalog';
import { apiClient } from './api-client';
import { requestFile } from './http';

/** Ventas, laboratorio, caja, facturación y reportes. */
export const moneyApi = {
  sales: (query: SaleListQuery = {}) => apiClient.get<Page<SaleSummary>>('/sales', { ...query }),

  sale: (id: number) => apiClient.get<SaleDetail>(`/sales/${id}`),

  saleTicket: (id: number) => apiClient.get<Ticket>(`/sales/${id}/ticket`),

  createSale: (payload: CreateSalePayload) => apiClient.post<SaleDetail>('/sales', payload),

  convertSale: (id: number, payload: ConvertSalePayload) =>
    apiClient.post<SaleDetail>(`/sales/${id}/convert`, payload),

  addPayment: (id: number, payload: PaymentPayload) =>
    apiClient.post<SaleDetail>(`/sales/${id}/payments`, payload),

  voidPayment: (id: number, paymentId: number) =>
    apiClient.post<SaleDetail>(`/sales/${id}/payments/${paymentId}/void`),

  deliverSale: (id: number, force = false) =>
    apiClient.post<SaleDetail>(`/sales/${id}/deliver`, force ? { force } : {}),

  cancelSale: (id: number, reason: string) =>
    apiClient.post<SaleDetail>(`/sales/${id}/cancel`, { reason }),

  updateSaleNotes: (id: number, notes: string) =>
    apiClient.patch<SaleDetail>(`/sales/${id}`, { notes }),

  updateSalePrescriptionFile: (id: number, prescriptionFileId: string | null) =>
    apiClient.patch<SaleDetail>(`/sales/${id}`, { prescriptionFileId }),

  uploadFile: (name: string, data: string) =>
    apiClient.post<StoredFileRef>('/files', { name, data }),

  /** El archivo llega como binario; regresa el tipo y el contenido en base64 para un `data:` URI. */
  fileContent: (id: string) => requestFile(`/files/${encodeURIComponent(id)}`),

  reservation: (id: number) => apiClient.get<StaffReservation>(`/reservations/${id}`),

  patients: (q: string, limit = 8) => apiClient.get<Page<PatientOption>>('/patients', { q, limit }),

  patient: (id: number) => apiClient.get<PatientOption>(`/patients/${id}`),

  createPatient: (payload: QuickPatientPayload) =>
    apiClient.post<PatientOption>('/patients', payload),

  patientExams: (patientId: number) => apiClient.get<PatientExam[]>(`/patients/${patientId}/exams`),

  labOrders: (query: LabListQuery = {}) =>
    apiClient.get<Page<LabOrderSummary>>('/lab-orders', { ...query }),

  labBoard: (branchId?: number) => apiClient.get<LabBoard>('/lab-orders/board', { branchId }),

  labOrder: (id: number) => apiClient.get<LabOrderDetail>(`/lab-orders/${id}`),

  createLabOrder: (payload: CreateLabOrderPayload) =>
    apiClient.post<LabOrderDetail>('/lab-orders', payload),

  updateLabOrder: (id: number, payload: UpdateLabOrderPayload) =>
    apiClient.patch<LabOrderDetail>(`/lab-orders/${id}`, payload),

  changeLabStatus: (id: number, status: LabOrderStatus, note?: string) =>
    apiClient.post<LabOrderDetail>(`/lab-orders/${id}/status`, { status, note }),

  currentCash: (branchId?: number) =>
    apiClient.get<CashSessionDetail | null>('/cash/current', { branchId }),

  openCash: (body: { branchId?: number; openingAmount: number }) =>
    apiClient.post<CashSessionDetail>('/cash/open', body),

  addCashMovement: (body: {
    branchId?: number;
    type: 'in' | 'out';
    amount: number;
    reason: string;
  }) => apiClient.post<CashSessionDetail>('/cash/movements', body),

  closeCash: (body: { branchId?: number; countedAmount: number; notes?: string }) =>
    apiClient.post<CashSessionDetail>('/cash/close', body),

  cashSessions: (query: CashSessionQuery = {}) =>
    apiClient.get<Page<CashSessionSummary>>('/cash/sessions', { ...query }),

  cashSession: (id: number) => apiClient.get<CashSessionDetail>(`/cash/sessions/${id}`),

  invoiceCatalogs: () => apiClient.get<InvoiceCatalogs>('/invoices/catalogs'),

  invoices: (query: InvoiceListQuery = {}) =>
    apiClient.get<Page<InvoiceSummary>>('/invoices', { ...query }),

  invoice: (id: number) => apiClient.get<InvoiceDetail>(`/invoices/${id}`),

  createInvoice: (payload: CreateInvoicePayload) =>
    apiClient.post<InvoiceDetail>('/invoices', payload),

  cancelInvoice: (id: number, reason: string) =>
    apiClient.post<InvoiceDetail>(`/invoices/${id}/cancel`, { reason }),

  salesReport: (query: ReportQuery, groupBy: SalesGroupBy) =>
    apiClient.get<SalesReport>('/reports/sales', { ...query, groupBy }),

  productsReport: (query: ReportQuery, limit = 10) =>
    apiClient.get<ProductsReport>('/reports/products', { ...query, limit }),

  commissionsReport: (query: ReportQuery) =>
    apiClient.get<CommissionsReport>('/reports/commissions', { ...query }),

  receivablesReport: (query: ReportQuery) =>
    apiClient.get<ReceivablesReport>('/reports/receivables', { ...query }),

  labReport: (query: ReportQuery) => apiClient.get<LabReport>('/reports/lab', { ...query }),

  reservationsReport: (query: ReportQuery) =>
    apiClient.get<ReservationsReport>('/reports/reservations', { ...query }),

  inventoryReport: (branchId?: number) =>
    apiClient.get<InventoryReport>('/reports/inventory', { branchId }),

  product: (id: number, branchId?: number) =>
    apiClient.get<ProductDetailView>(`/products/${id}`, { branchId }),

  lookupProduct: (code: string, branchId?: number) =>
    apiClient.get<ProductView>('/products/lookup', { code, branchId }),

  searchProducts: (q: string, branchId?: number, limit = 8) =>
    apiClient.get<Page<ProductView>>('/products', { q, branchId, limit }),
};
