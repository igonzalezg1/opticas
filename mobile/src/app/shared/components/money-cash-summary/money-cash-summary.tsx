import { Pressable, StyleSheet, View } from 'react-native';
import { t, tCount } from '../../../core/i18n/i18n';
import { CashSessionDetail, PAYMENT_METHODS } from '../../../core/models/money';
import { pesos } from '../../../core/utils/mexico';
import { formatDateTime } from '../../../core/utils/money';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Badge } from '../badge/badge';
import { MoneyRow } from '../money-row/money-row';
import { MoneySection } from '../money-section/money-section';
import { differenceText } from './cash-text';

interface Props {
  session: CashSessionDetail;
  zone: string;
  onOpenSale?: (saleId: number) => void;
}

/** Totales, entradas, salidas y pagos de una caja, abierta o cerrada. */
export function MoneyCashSummary({ session, zone, onOpenSale }: Props) {
  const totals = session.totals;
  const difference = session.difference ?? 0;
  const differenceTone = difference < 0 ? 'danger' : difference > 0 ? 'warning' : 'success';
  return (
    <View style={styles.box}>
      <MoneySection title={t('cash.summary.expected')} hint={t('cash.summary.expectedHint')}>
        <AppText variant="h1" style={styles.figure}>
          {pesos(totals.expectedCash)}
        </AppText>
        <View style={styles.rows}>
          <MoneyRow label={t('cash.summary.opening')} value={pesos(session.openingAmount)} />
          <MoneyRow
            label={t('cash.summary.cashPayments')}
            value={pesos(totals.byMethod.cash ?? 0)}
          />
          <MoneyRow label={t('cash.summary.cashIn')} value={`+${pesos(totals.cashIn)}`} />
          <MoneyRow label={t('cash.summary.cashOut')} value={`-${pesos(totals.cashOut)}`} />
          {session.closedAt ? (
            <>
              <MoneyRow label={t('cash.summary.counted')} value={pesos(session.countedAmount)} />
              <MoneyRow
                strong
                label={t('cash.summary.difference')}
                value={differenceText(session.difference)}
                tone={differenceTone}
              />
            </>
          ) : null}
        </View>
        {session.notes ? (
          <View>
            <AppText variant="overline" style={styles.muted}>
              {t('cash.summary.notes')}
            </AppText>
            <AppText>{session.notes}</AppText>
          </View>
        ) : null}
      </MoneySection>

      <MoneySection title={t('cash.summary.byMethod')}>
        <View style={styles.rows}>
          {PAYMENT_METHODS.map((method) => (
            <MoneyRow
              key={method}
              label={t(`sales.methods.${method}`)}
              value={pesos(totals.byMethod[method] ?? 0)}
            />
          ))}
          <View style={styles.total}>
            <MoneyRow
              strong
              large
              label={`${t('cash.summary.paymentsTotal')} · ${tCount(
                'cash.summary.paymentsCount',
                totals.paymentsCount
              )}`}
              value={pesos(totals.paymentsTotal)}
            />
          </View>
        </View>
      </MoneySection>

      <MoneySection title={t('cash.summary.movements')}>
        {!session.movements.length ? (
          <AppText style={styles.muted}>{t('cash.summary.noMovements')}</AppText>
        ) : (
          session.movements.map((movement) => (
            <View key={movement.id} style={styles.entry}>
              <View style={styles.entryText}>
                <AppText weight="semibold">
                  {movement.type === 'in' ? t('cash.summary.typeIn') : t('cash.summary.typeOut')}
                  <AppText style={styles.muted}> · {movement.reason}</AppText>
                </AppText>
                <AppText variant="small" style={styles.muted}>
                  {formatDateTime(movement.createdAt, zone)}
                  {movement.user.name
                    ? ` · ${t('cash.summary.movementBy', { name: movement.user.name })}`
                    : ''}
                </AppText>
              </View>
              <AppText
                weight="semibold"
                style={movement.type === 'in' ? styles.success : styles.danger}
              >
                {movement.type === 'in' ? '+' : '-'}
                {pesos(movement.amount)}
              </AppText>
            </View>
          ))
        )}
      </MoneySection>

      <MoneySection title={t('cash.summary.payments')}>
        {!session.payments.length ? (
          <AppText style={styles.muted}>{t('cash.summary.noPayments')}</AppText>
        ) : (
          session.payments.map((payment) => (
            <View key={payment.id} style={[styles.entry, payment.voidedAt && styles.voided]}>
              <View style={styles.entryText}>
                <View style={styles.inline}>
                  <Pressable
                    disabled={!onOpenSale || !payment.saleFolio}
                    accessibilityRole="link"
                    onPress={() => onOpenSale?.(payment.saleId)}
                  >
                    <AppText weight="semibold" style={onOpenSale ? styles.link : undefined}>
                      {t('cash.summary.sale', { folio: payment.saleFolio ?? '' })}
                    </AppText>
                  </Pressable>
                  <AppText style={styles.muted}>· {t(`sales.methods.${payment.method}`)}</AppText>
                  {payment.voidedAt ? (
                    <Badge tone="neutral" label={t('cash.summary.voided')} />
                  ) : null}
                </View>
                <AppText variant="small" style={styles.muted}>
                  {formatDateTime(payment.createdAt, zone)}
                  {payment.receivedBy.name
                    ? ` · ${t('cash.summary.receivedBy', { name: payment.receivedBy.name })}`
                    : ''}
                </AppText>
              </View>
              <AppText weight="semibold" style={payment.voidedAt ? styles.struck : undefined}>
                {pesos(payment.amount)}
              </AppText>
            </View>
          ))
        )}
      </MoneySection>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 16 },
    figure: { fontVariant: ['tabular-nums'] },
    rows: { gap: 8 },
    total: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: 10,
    },
    entry: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
    },
    entryText: { flex: 1, gap: 2 },
    inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    voided: { opacity: 0.6 },
    struck: { textDecorationLine: 'line-through' },
    muted: { color: colors.muted },
    link: { color: colors.brandText },
    success: { color: colors.successText },
    danger: { color: colors.dangerText },
  })
);
