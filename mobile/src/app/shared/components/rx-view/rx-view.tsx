import { StyleSheet, View } from 'react-native';
import { t } from '../../../core/i18n/i18n';
import { Prescription } from '../../../core/models/money';
import {
  formatAxis,
  formatDiopter,
  formatMillimeters,
  prescriptionHasData,
} from '../../../core/utils/sales';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';

const DISTANCES = ['pdFar', 'pdNear', 'pdRight', 'pdLeft', 'fittingHeight'] as const;

interface Props {
  rx: Prescription | null | undefined;
}

/** Receta de solo lectura: tabla OD/OI y distancias interpupilares. */
export function RxView({ rx }: Props) {
  if (!rx || !prescriptionHasData(rx)) {
    return <AppText style={styles.muted}>{t('sales.rx.empty')}</AppText>;
  }
  const distances = DISTANCES.filter((key) => rx[key] !== null && rx[key] !== undefined);
  const columns = ['sphere', 'cylinder', 'axis', 'add'] as const;
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <AppText variant="overline" style={[styles.eye, styles.muted]}>
          {t('sales.rx.eye')}
        </AppText>
        {columns.map((column) => (
          <AppText key={column} variant="overline" style={[styles.cell, styles.muted]}>
            {t(`sales.rx.${column}`)}
          </AppText>
        ))}
      </View>
      {(['od', 'os'] as const).map((key) => (
        <View key={key} style={[styles.row, styles.bordered]}>
          <AppText weight="semibold" style={styles.eye}>
            {t(`sales.rx.${key}`)}
          </AppText>
          <AppText style={styles.cell}>{formatDiopter(rx[key].sphere)}</AppText>
          <AppText style={styles.cell}>{formatDiopter(rx[key].cylinder)}</AppText>
          <AppText style={styles.cell}>{formatAxis(rx[key].axis)}</AppText>
          <AppText style={styles.cell}>{formatDiopter(rx[key].add)}</AppText>
        </View>
      ))}
      {distances.length ? (
        <View style={styles.distances}>
          {distances.map((key) => (
            <View key={key} style={styles.distance}>
              <AppText variant="small" style={styles.muted}>
                {t(`sales.rx.${key}`)}
              </AppText>
              <AppText weight="semibold">{formatMillimeters(rx[key])}</AppText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 4 },
    row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
    bordered: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    eye: { width: 48 },
    cell: { flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
    muted: { color: colors.muted },
    distances: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 6, paddingTop: 8 },
    distance: { gap: 0 },
  })
);
