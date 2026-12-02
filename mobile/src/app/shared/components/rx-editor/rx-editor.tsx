import { StyleSheet, View } from 'react-native';
import { t } from '../../../core/i18n/i18n';
import { EyeRx, Prescription } from '../../../core/models/money';
import { prescriptionProblem } from '../../../core/utils/sales';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { MoneyAmountField } from '../money-amount-field/money-amount-field';

type EyeKey = 'od' | 'os';
type EyeField = 'sphere' | 'cylinder' | 'axis' | 'add';
type DistanceKey = 'pdFar' | 'pdNear' | 'pdRight' | 'pdLeft' | 'fittingHeight';

const EYE_FIELDS: { key: EyeField; integer: boolean; negative: boolean }[] = [
  { key: 'sphere', integer: false, negative: true },
  { key: 'cylinder', integer: false, negative: true },
  { key: 'axis', integer: true, negative: false },
  { key: 'add', integer: false, negative: false },
];

const DISTANCES: DistanceKey[] = ['pdFar', 'pdNear', 'pdRight', 'pdLeft', 'fittingHeight'];

interface Props {
  rx: Prescription;
  onChange: (rx: Prescription) => void;
}

/** Captura de la graduación: esfera, cilindro, eje y adición por ojo, y distancias interpupilares. */
export function RxEditor({ rx, onChange }: Props) {
  const problem = prescriptionProblem(rx);

  const setEye = (eye: EyeKey, field: EyeField, value: number | null) => {
    const next: EyeRx = { ...rx[eye], [field]: value };
    onChange({ ...rx, [eye]: next });
  };

  return (
    <View style={styles.box}>
      {(['od', 'os'] as const).map((eye) => (
        <View key={eye} style={styles.group}>
          <AppText weight="semibold">{t(`sales.rx.${eye}Long`)}</AppText>
          <View style={styles.grid}>
            {EYE_FIELDS.map((field) => (
              <MoneyAmountField
                key={field.key}
                label={t(`sales.rx.${field.key}`)}
                integer={field.integer}
                allowNegative={field.negative}
                value={rx[eye][field.key] ?? null}
                onChange={(value) => setEye(eye, field.key, value)}
                containerStyle={styles.cell}
              />
            ))}
          </View>
        </View>
      ))}
      <View style={styles.group}>
        <AppText weight="semibold">{t('sales.rx.pd')}</AppText>
        <View style={styles.grid}>
          {DISTANCES.map((key) => (
            <MoneyAmountField
              key={key}
              label={t(`sales.rx.${key}`)}
              value={rx[key] ?? null}
              onChange={(value) => onChange({ ...rx, [key]: value })}
              containerStyle={styles.cell}
            />
          ))}
        </View>
        <AppText variant="small" style={styles.muted}>
          {t('sales.rx.mm')}
        </AppText>
      </View>
      {problem ? (
        <AppText accessibilityRole="alert" style={styles.warning}>
          {t(`sales.pos.rx.invalid.${problem}`)}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 16 },
    group: { gap: 8 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    cell: { width: '47%', flexGrow: 1 },
    muted: { color: colors.muted },
    warning: { color: colors.warningText },
  })
);
