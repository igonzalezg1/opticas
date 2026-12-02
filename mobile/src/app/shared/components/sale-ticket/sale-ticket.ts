import { t } from '../../../core/i18n/i18n';
import { Ticket } from '../../../core/models/money';
import { addressLine, formatPhone, pesos } from '../../../core/utils/mexico';
import { textBlock } from '../money-print/money-print';

/** El ticket de una venta como texto para compartir; trae lo mismo que el de la web. */
export function ticketText(ticket: Ticket, signedRx = false): string {
  const phone = ticket.branch.phone ?? ticket.optica.phone;
  const address = addressLine(ticket.branch);
  const lines: (string | null | false)[] = [
    ticket.optica.name,
    ticket.optica.legalName,
    ticket.optica.rfc && t('sales.ticket.rfc', { rfc: ticket.optica.rfc }),
    ticket.branch.name,
    address || null,
    phone && t('sales.ticket.phone', { phone: formatPhone(phone) }),
    '',
    `${t('sales.ticket.folio')}: ${ticket.folio}`,
    `${t('sales.ticket.date')}: ${ticket.date}`,
    ticket.seller && `${t('sales.ticket.seller')}: ${ticket.seller}`,
    ticket.patient && `${t('sales.ticket.patient')}: ${ticket.patient}`,
    ticket.status === 'quote' && t('sales.ticket.quote'),
    ticket.status === 'cancelled' && t('sales.ticket.cancelled'),
    '',
  ];
  for (const item of ticket.items) {
    lines.push(`${item.quantity} x ${item.description}  ${pesos(item.total)}`);
    if (item.discount > 0) lines.push(`   -${pesos(item.discount)}`);
  }
  lines.push('');
  if (ticket.discount > 0) {
    lines.push(`${t('sales.ticket.subtotal')}: ${pesos(ticket.subtotal)}`);
    lines.push(`${t('sales.ticket.discount')}: -${pesos(ticket.discount)}`);
  }
  lines.push(
    `${t('sales.ticket.total')}: ${pesos(ticket.total)}`,
    `${t('sales.ticket.base')}: ${pesos(ticket.tax.subtotal)}`,
    `${t('sales.ticket.tax')}: ${pesos(ticket.tax.tax)}`
  );
  if (ticket.payments.length) {
    lines.push('', t('sales.ticket.payments'));
    for (const payment of ticket.payments) {
      const reference = payment.reference ? ` · ${payment.reference}` : '';
      lines.push(`${t(`sales.methods.${payment.method}`)}${reference}: ${pesos(payment.amount)}`);
    }
    lines.push(`${t('sales.ticket.paid')}: ${pesos(ticket.paid)}`);
    if (ticket.balance > 0) lines.push(`${t('sales.ticket.balance')}: ${pesos(ticket.balance)}`);
  }
  if (signedRx) lines.push('', t('sales.ticket.signedRx'));
  lines.push('', t('sales.ticket.thanks'));
  return textBlock(lines);
}
