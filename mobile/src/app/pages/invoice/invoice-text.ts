import { t } from '../../core/i18n/i18n';
import { InvoiceDetail } from '../../core/models/money';
import { pesos } from '../../core/utils/mexico';
import { textBlock } from '../../shared/components/money-print/money-print';

const withName = (key: string, name: string | null) => (name ? `${key} · ${name}` : key);

/** La factura como texto para compartir; trae lo mismo que la hoja impresa de la web. */
export function invoiceText(invoice: InvoiceDetail, cancelledOn: string): string {
  const lines: (string | null | false)[] = [
    invoice.simulated && (invoice.legend ?? t('invoices.simulatedBanner')),
    invoice.status === 'cancelled' &&
      t('invoices.detail.cancelledInfo', { date: cancelledOn, reason: invoice.cancelReason ?? '' }),
    `CFDI 4.0 · ${invoice.folio}`,
    `${t('invoices.detail.sale')}: ${invoice.sale.folio}`,
    `${t('invoices.detail.stampedAt')}: ${invoice.stampedLocal}`,
    `${t('invoices.detail.expeditionPlace')}: ${
      invoice.branch.postalCode ?? invoice.issuer.postalCode
    }`,
    '',
    t('invoices.detail.issuer'),
    invoice.issuer.legalName,
    `${t('invoices.detail.rfc')}: ${invoice.issuer.rfc}`,
    `${t('invoices.detail.taxRegime')}: ${withName(
      invoice.issuer.taxRegime,
      invoice.issuer.taxRegimeName
    )}`,
    `${t('invoices.detail.postalCode')}: ${invoice.issuer.postalCode}`,
    '',
    t('invoices.detail.receiver'),
    invoice.receiver.legalName,
    `${t('invoices.detail.rfc')}: ${invoice.receiver.rfc}`,
    `${t('invoices.detail.taxRegime')}: ${withName(
      invoice.receiver.taxRegime,
      invoice.receiver.taxRegimeName
    )}`,
    `${t('invoices.detail.cfdiUse')}: ${withName(
      invoice.receiver.cfdiUse,
      invoice.receiver.cfdiUseName
    )}`,
    `${t('invoices.detail.postalCode')}: ${invoice.receiver.postalCode}`,
    '',
    t('invoices.detail.concepts'),
  ];
  for (const concept of invoice.concepts) {
    const discount = concept.discount ? ` (-${pesos(concept.discount)})` : '';
    lines.push(
      `${concept.quantity} x ${concept.description} · ${pesos(
        concept.unitPrice
      )}${discount}: ${pesos(concept.amount)}`
    );
  }
  lines.push(
    '',
    `${t('invoices.detail.paymentForm')}: ${withName(
      invoice.paymentForm,
      invoice.paymentFormName
    )}`,
    `${t('invoices.detail.paymentMethod')}: ${withName(
      invoice.paymentMethod,
      invoice.paymentMethodName
    )}`,
    `${t('invoices.detail.fiscalFolio')}: ${invoice.uuid}`,
    ''
  );
  if (invoice.saleDiscount > 0) {
    lines.push(`${t('invoices.detail.saleDiscount')}: -${pesos(invoice.saleDiscount)}`);
  }
  lines.push(
    `${t('invoices.detail.subtotal')}: ${pesos(invoice.subtotal)}`,
    `${t('invoices.detail.tax')}: ${pesos(invoice.tax)}`,
    `${t('invoices.detail.total')}: ${pesos(invoice.total)}`,
    '',
    t('invoices.detail.pricesNote'),
    invoice.simulated && t('invoices.simulatedBanner')
  );
  return textBlock(lines);
}
