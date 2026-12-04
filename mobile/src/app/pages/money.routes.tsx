import type { AppScreen } from '../core/services/navigation';
import { INVOICING_ENABLED } from '../core/utils/features';
import { CashPage } from './cash/cash';
import { CashSessionPage } from './cash-session/cash-session';
import { InvoicePage } from './invoice/invoice';
import { InvoicesPage } from './invoices/invoices';
import { LabPage } from './lab/lab';
import { LabOrderPage } from './lab-order/lab-order';
import { NewSalePage } from './new-sale/new-sale';
import { ReportsPage } from './reports/reports';
import { SalePage } from './sale/sale';
import { SalesPage } from './sales/sales';

/** Pantallas del dinero (ventas, laboratorio, caja, facturas y reportes) con sus parámetros. */
export type MoneyParamList = {
  Sales: undefined;
  /** Con `reservationId` se precarga el apartado; con `patientId` y `examId`, el paciente y su receta. */
  NewSale: { reservationId?: number; patientId?: number; examId?: number } | undefined;
  Sale: { id: number };
  Lab: undefined;
  LabOrder: { id: number };
  Cash: undefined;
  CashSession: { id: number };
  Invoices: undefined;
  Invoice: { id: number };
  Reports: undefined;
};

const invoiceScreens: AppScreen[] = [
  { name: 'Invoices', getComponent: () => InvoicesPage },
  { name: 'Invoice', getComponent: () => InvoicePage },
];

export const moneyScreens: AppScreen[] = [
  { name: 'Sales', getComponent: () => SalesPage },
  { name: 'NewSale', getComponent: () => NewSalePage },
  { name: 'Sale', getComponent: () => SalePage },
  { name: 'Lab', getComponent: () => LabPage },
  { name: 'LabOrder', getComponent: () => LabOrderPage },
  { name: 'Cash', getComponent: () => CashPage },
  { name: 'CashSession', getComponent: () => CashSessionPage },
  ...(INVOICING_ENABLED ? invoiceScreens : []),
  { name: 'Reports', getComponent: () => ReportsPage },
];
