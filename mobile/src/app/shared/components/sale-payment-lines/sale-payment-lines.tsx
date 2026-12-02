import { StyleSheet, View } from 'react-native';
import { t } from '../../../core/i18n/i18n';
import { PAYMENT_METHODS, PaymentMethod } from '../../../core/models/money';
import { pesos } from '../../../core/utils/mexico';
import { PaymentLine, paymentsTotal, remainingBalance, round2 } from '../../../core/utils/sales';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Button } from '../button/button';
import { MoneyAmountField } from '../money-amount-field/money-amount-field';
import { MoneyChips } from '../money-chips/money-chips';
import { TextField } from '../text-field/text-field';

let nextKey = 1;

export const newPaymentLine = (method: PaymentMethod, amount: number): PaymentLine => ({
  key: `pay-${nextKey++}`,
  method,
  amount,
  reference: '',
  received: null,
});

interface Props {
  lines: PaymentLine[];
  onChange: (lines: PaymentLine[]) => void;
  due: number;
  single?: boolean;
}

const METHOD_OPTIONS = PAYMENT_METHODS.map((method) => ({
  value: method,
  label: t(`sales.methods.${method}`),
}));

/** Pagos de una venta: forma, monto, referencia y, en efectivo, lo recibido y el cambio. */
export function SalePaymentLines({ lines, onChange, due, single = false }: Props) {
  const remaining = remainingBalance(due, lines);
  const exceeds = Math.max(0, round2(paymentsTotal(lines) - due));

  const patch = (key: string, changes: Partial<PaymentLine>) =>
    onChange(lines.map((line) => (line.key === key ? { ...line, ...changes } : line)));

  const add = () => {
    const method: PaymentMethod = lines.some((line) => line.method === 'cash') ? 'card' : 'cash';
    onChange([...lines, newPaymentLine(method, remaining)]);
  };

  const fillRest = (line: PaymentLine) => {
    const others = paymentsTotal(lines.filter((other) => other.key !== line.key));
    patch(line.key, { amount: Math.max(0, round2(due - others)) });
  };

  return (
    <View style={styles.box}>
      {lines.map((line) => {
        const short =
          line.method === 'cash' && line.received !== null && line.received < line.amount;
        const change =
          line.method === 'cash' && line.received !== null
            ? Math.max(0, round2(line.received - line.amount))
            : 0;
        return (
          <View key={line.key} style={styles.line}>
            <AppText weight="medium">{t('sales.pos.pay.method')}</AppText>
            <MoneyChips
              options={METHOD_OPTIONS}
              value={line.method}
              onChange={(method) =>
                patch(line.key, { method, received: method === 'cash' ? line.received : null })
              }
            />
            <MoneyAmountField
              label={t('sales.pos.pay.amount')}
              value={line.amount || null}
              onChange={(value) => patch(line.key, { amount: Math.max(0, value ?? 0) })}
            />
            {line.method === 'cash' ? (
              <View style={styles.received}>
                <MoneyAmountField
                  label={t('sales.pos.pay.received')}
                  value={line.received}
                  onChange={(value) => patch(line.key, { received: value })}
                  error={short ? t('sales.pos.pay.receivedShort') : null}
                />
                {!short && change > 0 ? (
                  <AppText weight="semibold" style={styles.change}>
                    {t('sales.pos.pay.change', { amount: pesos(change) })}
                  </AppText>
                ) : null}
              </View>
            ) : (
              <TextField
                label={t('sales.pos.pay.reference')}
                placeholder={t('sales.pos.pay.referencePlaceholder')}
                maxLength={60}
                autoCorrect={false}
                value={line.reference}
                onChangeText={(reference) => patch(line.key, { reference })}
              />
            )}
            <View style={styles.actions}>
              <Button
                size="sm"
                variant="secondary"
                label={t('sales.pos.pay.fillRest')}
                onPress={() => fillRest(line)}
              />
              {!single ? (
                <Button
                  size="sm"
                  variant="ghost"
                  label={t('sales.pos.pay.remove')}
                  onPress={() => onChange(lines.filter((other) => other.key !== line.key))}
                />
              ) : null}
            </View>
          </View>
        );
      })}
      {!single ? (
        <>
          {!lines.length ? <AppText style={styles.muted}>{t('sales.pos.pay.none')}</AppText> : null}
          <Button
            size="sm"
            variant="secondary"
            icon="plus"
            label={t('sales.pos.pay.add')}
            onPress={add}
          />
        </>
      ) : null}
      {exceeds > 0 ? (
        <View style={styles.exceeds} accessibilityRole="alert">
          <AppText style={styles.exceedsText}>
            {t('sales.pos.pay.exceeds', { amount: pesos(exceeds) })}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 12 },
    line: {
      gap: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 12,
    },
    received: { gap: 6 },
    change: { color: colors.successText },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    muted: { color: colors.muted },
    exceeds: { borderRadius: 12, backgroundColor: colors.dangerSoft, padding: 12 },
    exceedsText: { color: colors.dangerText },
  })
);
