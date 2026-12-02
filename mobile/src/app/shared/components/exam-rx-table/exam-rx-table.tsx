import { StyleSheet, View } from 'react-native';
import { t } from '../../../core/i18n/i18n';
import { Prescription } from '../../../core/models/clinic';
import { formatAxis, formatDiopter, MEASURES } from '../../../core/utils/prescription';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';

interface Props {
  prescription: Prescription;
  large?: boolean;
  caption?: string;
}

function cell(prescription: Prescription, side: 'od' | 'os', column: string): string {
  const eye = prescription[side];
  switch (column) {
    case 'sphere':
      return formatDiopter(eye.sphere);
    case 'cylinder':
      return eye.cylinder ? formatDiopter(eye.cylinder) : '—';
    case 'axis':
      return eye.cylinder ? formatAxis(eye.axis) : '—';
    case 'add':
      return eye.add ? formatDiopter(eye.add) : '—';
    case 'prism':
      return eye.prism
        ? `${eye.prism}${eye.prismBase ? ` ${t(`exams.rx.bases.${eye.prismBase}`)}` : ''}`
        : '—';
    default:
      return eye.acuity || '—';
  }
}

/** Graduación OD/OI de solo lectura, con las columnas que tengan datos. */
export function ExamRxTable({ prescription, large = false, caption }: Props) {
  const { od, os } = prescription;
  const columns = ['sphere', 'cylinder', 'axis'];
  if (od.add || os.add) columns.push('add');
  if (od.prism || os.prism) columns.push('prism');
  if (od.acuity || os.acuity) columns.push('acuity');
  const measures = MEASURES.filter((key) => prescription[key] !== null);

  return (
    <View accessibilityLabel={caption}>
      <View style={styles.row}>
        <View style={styles.eye} />
        {columns.map((column) => (
          <AppText key={column} variant="overline" style={styles.head}>
            {t(`exams.rx.fields.${column}`)}
          </AppText>
        ))}
      </View>
      {(['od', 'os'] as const).map((side) => (
        <View key={side} style={[styles.row, styles.line]}>
          <AppText weight="bold" style={[styles.eye, styles.muted]}>
            {t(`exams.rx.eyes.${side}`)}
          </AppText>
          {columns.map((column) => (
            <AppText
              key={column}
              weight="semibold"
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.value, large ? styles.large : styles.regular]}
            >
              {cell(prescription, side, column)}
            </AppText>
          ))}
        </View>
      ))}
      {measures.length ? (
        <View style={styles.measures}>
          {measures.map((key) => (
            <AppText key={key} variant="small" style={styles.muted}>
              {t(`exams.rx.measures.${key}`)}{' '}
              <AppText variant="small" weight="semibold">
                {prescription[key]} mm
              </AppText>
            </AppText>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8 },
    line: { borderTopWidth: 1, borderTopColor: colors.border },
    eye: { width: 32 },
    head: { flex: 1, textAlign: 'right', color: colors.muted },
    value: { flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
    regular: { fontSize: 16, lineHeight: 22 },
    large: { fontSize: 20, lineHeight: 28 },
    muted: { color: colors.muted },
    measures: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2, paddingTop: 8 },
  })
);
