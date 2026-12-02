import { t, tCount } from '../../../core/i18n/i18n';
import { CashSessionDetail, PAYMENT_METHODS } from '../../../core/models/money';
import { pesos } from '../../../core/utils/mexico';
import { formatDateTime } from '../../../core/utils/money';
import { textBlock } from '../money-print/money-print';

export function differenceText(difference: number | null): string {
  if (difference === null) return '';
  if (difference < 0)
    return t('cash.summary.differenceShort', { amount: pesos(Math.abs(difference)) });
  if (difference > 0) return t('cash.summary.differenceOver', { amount: pesos(difference) });
  return t('cash.summary.differenceZero');
}

/** El corte de caja como texto para compartir; trae lo mismo que la hoja impresa de la web. */
export function cashText(session: CashSessionDetail, zone: string): string {
  const totals = session.totals;
  const lines: (string | null | false)[] = [
    t('cash.session.title'),
    session.branch.name,
    `${t('cash.session.opened')}: ${formatDateTime(session.openedAt, zone)} · ${t(
      'cash.session.openedBy'
    )}: ${session.openedBy.name ?? ''}`,
    session.closedAt
      ? `${t('cash.session.closed')}: ${formatDateTime(session.closedAt, zone)} · ${t(
          'cash.session.closedBy'
        )}: ${session.closedBy?.name ?? ''}`
      : `${t('cash.session.closed')}: ${t('cash.session.stillOpen')}`,
    '',
    `${t('cash.summary.expected')}: ${pesos(totals.expectedCash)}`,
    `${t('cash.summary.opening')}: ${pesos(session.openingAmount)}`,
    `${t('cash.summary.cashPayments')}: ${pesos(totals.byMethod.cash ?? 0)}`,
    `${t('cash.summary.cashIn')}: +${pesos(totals.cashIn)}`,
    `${t('cash.summary.cashOut')}: -${pesos(totals.cashOut)}`,
  ];
  if (session.closedAt) {
    lines.push(
      `${t('cash.summary.counted')}: ${pesos(session.countedAmount)}`,
      `${t('cash.summary.difference')}: ${differenceText(session.difference)}`
    );
  }
  if (session.notes) lines.push(`${t('cash.summary.notes')}: ${session.notes}`);
  lines.push('', t('cash.summary.byMethod'));
  for (const method of PAYMENT_METHODS) {
    lines.push(`${t(`sales.methods.${method}`)}: ${pesos(totals.byMethod[method] ?? 0)}`);
  }
  lines.push(
    `${t('cash.summary.paymentsTotal')}: ${pesos(totals.paymentsTotal)} · ${tCount(
      'cash.summary.paymentsCount',
      totals.paymentsCount
    )}`
  );
  lines.push('', t('cash.summary.movements'));
  if (!session.movements.length) lines.push(t('cash.summary.noMovements'));
  for (const movement of session.movements) {
    const type = movement.type === 'in' ? t('cash.summary.typeIn') : t('cash.summary.typeOut');
    const sign = movement.type === 'in' ? '+' : '-';
    lines.push(
      `${type} · ${movement.reason}: ${sign}${pesos(movement.amount)} (${formatDateTime(
        movement.createdAt,
        zone
      )})`
    );
  }
  lines.push('', t('cash.summary.payments'));
  if (!session.payments.length) lines.push(t('cash.summary.noPayments'));
  for (const payment of session.payments) {
    const voided = payment.voidedAt ? ` · ${t('cash.summary.voided')}` : '';
    lines.push(
      `${t('cash.summary.sale', { folio: payment.saleFolio ?? '' })} · ${t(
        `sales.methods.${payment.method}`
      )}${voided}: ${pesos(payment.amount)}`
    );
  }
  return textBlock(lines);
}
