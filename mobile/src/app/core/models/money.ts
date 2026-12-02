import { ProductKind } from './catalog';
import { FiscalData } from './models';

export type { ProductKind };

export const SALE_STATUSES = ['quote', 'open', 'paid', 'cancelled'] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];

export const PAYMENT_METHODS = ['cash', 'card', 'transfer', 'msi', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const LAB_ORDER_STATUSES = [
  'ordered',
  'in_lab',
  'beveling',
  'ready',
  'delivered',
  'cancelled',
] as const;
export type LabOrderStatus = (typeof LAB_ORDER_STATUSES)[number];

/** Columnas del tablero de laboratorio, en el orden del trabajo. */
export const LAB_BOARD_STATUSES = ['ordered', 'in_lab', 'beveling', 'ready', 'delivered'] as const;

export type PrismBase = 'up' | 'down' | 'in' | 'out';
export const PRISM_BASES: PrismBase[] = ['up', 'down', 'in', 'out'];

export interface EyeRx {
  sphere?: number | null;
  cylinder?: number | null;
  axis?: number | null;
  add?: number | null;
  prism?: number | null;
  prismBase?: PrismBase | null;
  acuity?: string | null;
}

export interface Prescription {
  od: EyeRx;
  os: EyeRx;
  pdFar?: number | null;
  pdNear?: number | null;
  pdRight?: number | null;
  pdLeft?: number | null;
  fittingHeight?: number | null;
}

export interface LensDetail {
  design?: string | null;
  material?: string | null;
  treatments?: string[];
  tint?: string | null;
  notes?: string | null;
}

export interface Person {
  id: number;
  name: string | null;
}

export interface PatientRef {
  id: number;
  name: string;
  phone: string | null;
}

export interface PatientOption {
  id: number;
  fullName: string;
  phone: string | null;
  email: string | null;
  fiscal: FiscalData | null;
}

export interface PatientExam {
  id: number;
  examinedAt: string;
  reason: string | null;
  prescription: Prescription;
}

export interface QuickPatientPayload {
  firstName: string;
  lastName?: string;
  phone?: string;
  acceptPrivacy?: boolean;
}

export interface SaleItemPayload {
  productId?: number;
  kind?: ProductKind;
  description?: string;
  quantity: number;
  unitPrice?: number;
  discount?: number;
  lensDetail?: LensDetail;
  warrantyMonths?: number;
}

export interface PaymentPayload {
  method: PaymentMethod;
  amount: number;
  reference?: string;
}

export interface LabOrderDraft {
  labName?: string;
  promisedOn?: string;
  frameDescription?: string;
  notes?: string;
  lensDetail?: LensDetail;
}

export interface StoredFileRef {
  id: string;
  name: string;
  mime: string;
  size: number;
}

export interface CreateSalePayload {
  status: 'quote' | 'sale';
  branchId?: number;
  patientId?: number;
  sellerId?: number;
  examId?: number;
  prescription?: Prescription;
  prescriptionFileId?: string;
  reservationId?: number;
  discount?: number;
  notes?: string;
  items: SaleItemPayload[];
  payments?: PaymentPayload[];
  labOrder?: LabOrderDraft;
}

export interface ConvertSalePayload {
  prescriptionFileId?: string;
  payments?: PaymentPayload[];
  labOrder?: LabOrderDraft;
}

export interface SaleListQuery {
  status?: SaleStatus;
  branchId?: number;
  patientId?: number;
  sellerId?: number;
  from?: string;
  to?: string;
  q?: string;
  withBalance?: boolean;
  page?: number;
  limit?: number;
}

export interface SaleSummary {
  id: number;
  folio: string;
  status: SaleStatus;
  branchId: number;
  createdAt: string;
  deliveredAt: string | null;
  total: number;
  paid: number;
  balance: number;
  patient: PatientRef | null;
  seller: Person;
}

export interface SaleItemView {
  id: number;
  productId: number | null;
  kind: ProductKind;
  description: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
  lensDetail: LensDetail | null;
  warrantyMonths: number | null;
}

export interface SalePaymentView {
  id: number;
  method: PaymentMethod;
  amount: number;
  reference: string | null;
  cashSessionId: number | null;
  createdAt: string;
  voidedAt: string | null;
  receivedBy: Person;
}

export interface SaleDetail extends SaleSummary {
  branch: { id: number; name: string; timezone: string };
  examId: number | null;
  prescription: Prescription | null;
  prescriptionFile: StoredFileRef | null;
  notes: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  subtotal: number;
  discount: number;
  items: SaleItemView[];
  payments: SalePaymentView[];
  labOrders: {
    id: number;
    folio: string;
    status: LabOrderStatus;
    promisedOn: string | null;
    labName: string | null;
  }[];
  invoice: {
    id: number;
    series: string;
    folio: string;
    uuid: string;
    status: 'stamped' | 'cancelled';
    stampedAt: string;
  } | null;
  reservation: { id: number; code: string; status: string } | null;
}

export interface Ticket {
  optica: { name: string; phone: string | null; rfc: string | null; legalName: string | null };
  branch: {
    name: string;
    street: string | null;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    phone: string | null;
    timezone: string;
  };
  folio: string;
  status: SaleStatus;
  date: string;
  seller: string | null;
  patient: string | null;
  items: {
    description: string;
    quantity: number;
    unitPrice: number;
    discount: number;
    total: number;
  }[];
  subtotal: number;
  discount: number;
  total: number;
  tax: { subtotal: number; tax: number };
  payments: { method: PaymentMethod; amount: number; reference: string | null }[];
  paid: number;
  balance: number;
}

export interface StaffReservation {
  id: number;
  code: string;
  status: string;
  quantity: number;
  price: number;
  customerName: string;
  customerPhone: string;
  patientId: number | null;
  saleId: number | null;
  product: {
    id: number;
    name: string;
    brand: string | null;
    model: string | null;
    sku: string | null;
  };
  branch: { id: number; name: string };
}

export interface LabOrderSummary {
  id: number;
  folio: string;
  status: LabOrderStatus;
  branchId: number;
  saleId: number;
  saleFolio: string | null;
  patient: PatientRef | null;
  labName: string | null;
  frameDescription: string | null;
  promisedOn: string | null;
  late: boolean;
  notifiedAt: string | null;
  createdAt: string;
}

export interface LabHistoryEntry {
  status: LabOrderStatus;
  at: string;
  userId: number | null;
  userName: string | null;
  note?: string | null;
}

export interface LabOrderDetail extends LabOrderSummary {
  branch: { id: number; name: string };
  prescription: Prescription;
  prescriptionFile: StoredFileRef | null;
  lensDetail: LensDetail;
  notes: string | null;
  sale: {
    id: number;
    folio: string | null;
    status: SaleStatus | null;
    total: number;
    paid: number;
    balance: number;
  };
  history: LabHistoryEntry[];
  whatsappLink: string | null;
}

export interface LabListQuery {
  status?: LabOrderStatus;
  branchId?: number;
  late?: boolean;
  q?: string;
  page?: number;
  limit?: number;
}

export interface LabBoard {
  counts: Record<LabOrderStatus, number>;
  late: number;
}

export interface CreateLabOrderPayload {
  saleId: number;
  labName?: string;
  promisedOn?: string;
  frameDescription?: string;
  notes?: string;
  lensDetail?: LensDetail;
  prescription?: Prescription;
}

export interface UpdateLabOrderPayload {
  labName?: string | null;
  promisedOn?: string | null;
  notes?: string | null;
  lensDetail?: LensDetail | null;
  frameDescription?: string | null;
}

export interface CashTotals {
  byMethod: Record<PaymentMethod, number>;
  paymentsCount: number;
  paymentsTotal: number;
  cashIn: number;
  cashOut: number;
  expectedCash: number;
}

export interface CashPaymentView {
  id: number;
  saleId: number;
  saleFolio: string | null;
  method: PaymentMethod;
  amount: number;
  reference: string | null;
  createdAt: string;
  voidedAt: string | null;
  receivedBy: Person;
}

export interface CashMovementView {
  id: number;
  type: 'in' | 'out';
  amount: number;
  reason: string;
  createdAt: string;
  user: Person;
}

export interface CashSessionDetail {
  id: number;
  branch: { id: number; name: string };
  openedAt: string;
  closedAt: string | null;
  openedBy: Person;
  closedBy: Person | null;
  openingAmount: number;
  expectedAmount: number | null;
  countedAmount: number | null;
  difference: number | null;
  notes: string | null;
  totals: CashTotals;
  payments: CashPaymentView[];
  movements: CashMovementView[];
}

export interface CashSessionSummary {
  id: number;
  branchId: number;
  openedAt: string;
  closedAt: string | null;
  openedBy: Person;
  closedBy: Person | null;
  openingAmount: number;
  expectedAmount: number | null;
  countedAmount: number | null;
  difference: number | null;
}

export interface CashSessionQuery {
  branchId?: number;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface SatOption {
  key: string;
  description: string;
}

export interface InvoiceCatalogs {
  taxRegimes: SatOption[];
  cfdiUses: SatOption[];
  paymentForms: SatOption[];
  paymentMethods: SatOption[];
}

export type InvoiceStatus = 'stamped' | 'cancelled';

export interface CreateInvoicePayload {
  saleId: number;
  receiver?: FiscalData;
  paymentForm?: string;
  paymentMethod?: 'PUE' | 'PPD';
  saveReceiver?: boolean;
}

export interface InvoiceSummary {
  id: number;
  series: string;
  folio: string;
  uuid: string;
  status: InvoiceStatus;
  saleId: number;
  saleFolio: string | null;
  receiver: { rfc: string; legalName: string };
  total: number;
  paymentMethod: string;
  simulated: boolean;
  stampedAt: string;
  cancelledAt: string | null;
}

export interface InvoiceListQuery {
  status?: InvoiceStatus;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export interface InvoiceConcept {
  description: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  amount: number;
  subtotal: number;
  tax: number;
}

export interface InvoiceDetail {
  id: number;
  status: InvoiceStatus;
  series: string;
  folio: string;
  uuid: string;
  simulated: boolean;
  legend: string | null;
  stampedAt: string;
  stampedLocal: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  sale: { id: number; folio: string };
  branch: { id: number; name: string; postalCode: string | null };
  issuer: FiscalData & { taxRegimeName: string | null };
  receiver: FiscalData & { taxRegimeName: string | null; cfdiUseName: string | null };
  paymentForm: string;
  paymentFormName: string | null;
  paymentMethod: string;
  paymentMethodName: string | null;
  concepts: InvoiceConcept[];
  saleDiscount: number;
  subtotal: number;
  tax: number;
  total: number;
}

export interface ReportQuery {
  from: string;
  to: string;
  branchId?: number;
}

export type SalesGroupBy = 'day' | 'branch' | 'seller' | 'method';

export interface SalesReport {
  from: string;
  to: string;
  groupBy: string;
  summary: {
    sales: number;
    sold: number;
    collected: number;
    discounts: number;
    averageTicket: number;
  };
  breakdown: {
    key: string;
    label: string;
    sales: number;
    sold: number;
    discounts: number;
    collected: number;
    payments: number;
  }[];
}

export interface ProductsReport {
  from: string;
  to: string;
  items: {
    productId: number | null;
    kind: ProductKind;
    description: string;
    brand: string | null;
    model: string | null;
    units: number;
    amount: number;
  }[];
}

export interface CommissionsReport {
  from: string;
  to: string;
  items: {
    seller: Person;
    sales: number;
    sold: number;
    commissionRate: number;
    commission: number;
  }[];
  totals: { sales: number; sold: number; commission: number };
}

export interface ReceivablesReport {
  from: string;
  to: string;
  items: {
    saleId: number;
    folio: string;
    branchId: number;
    patient: PatientRef | null;
    createdAt: string;
    total: number;
    paid: number;
    balance: number;
    daysSinceSale: number;
  }[];
  totalBalance: number;
}

export interface LabReport {
  from: string;
  to: string;
  total: number;
  byStatus: Record<string, number>;
  lateCount: number;
  late: {
    id: number;
    folio: string;
    status: LabOrderStatus;
    patient: string | null;
    promisedOn: string;
    daysLate: number;
  }[];
  readyCount: number;
  averageDaysToReady: number | null;
}

export interface ReservationsReport {
  from: string;
  to: string;
  created: number;
  confirmed: number;
  sold: number;
  expired: number;
  rejected: number;
  cancelled: number;
  pending: number;
  soldRate: number;
}

export interface InventoryReport {
  items: {
    branchId: number;
    branch: string | null;
    pieces: number;
    reserved: number;
    valueAtPrice: number;
    valueAtCost: number;
  }[];
  totals: { pieces: number; reserved: number; valueAtPrice: number; valueAtCost: number };
}
