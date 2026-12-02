import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../../../core/i18n/i18n';
import { DayRange, RangePreset, isValidRange, rangeFor } from '../../../core/utils/money';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { MoneyChips } from '../money-chips/money-chips';
import { MoneyDayField } from '../money-day-field/money-day-field';

const PRESETS: RangePreset[] = ['today', 'week', 'month', 'lastMonth', 'custom'];

interface Props {
  range: DayRange;
  today: string;
  onChange: (range: DayRange) => void;
}

/** Periodo de un reporte: atajos (hoy, 7 días, este mes, mes pasado) o fechas a mano. */
export function MoneyRange({ range, today, onChange }: Props) {
  const [active, setActive] = useState<RangePreset>('month');

  const choose = (preset: RangePreset) => {
    setActive(preset);
    if (preset !== 'custom') onChange(rangeFor(preset, today));
  };

  return (
    <View style={styles.box}>
      <MoneyChips
        scroll
        accessibilityLabel={t('reports.range.label')}
        options={PRESETS.map((preset) => ({ value: preset, label: t(`reports.range.${preset}`) }))}
        value={active}
        onChange={choose}
      />
      {active === 'custom' ? (
        <>
          <View style={styles.dates}>
            <MoneyDayField
              label={t('reports.range.from')}
              value={range.from}
              onChange={(from) => onChange({ from, to: range.to })}
              containerStyle={styles.date}
            />
            <MoneyDayField
              label={t('reports.range.to')}
              value={range.to}
              onChange={(to) => onChange({ from: range.from, to })}
              containerStyle={styles.date}
            />
          </View>
          {!isValidRange(range) ? (
            <AppText style={styles.error}>{t('reports.range.invalid')}</AppText>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 12 },
    dates: { flexDirection: 'row', gap: 12 },
    date: { flex: 1 },
    error: { color: colors.dangerText },
  })
);
