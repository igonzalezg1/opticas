import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';

type Tone = 'success' | 'danger' | 'warning';

interface Props {
  label: string;
  value: string;
  strong?: boolean;
  large?: boolean;
  muted?: boolean;
  tone?: Tone;
  style?: StyleProp<ViewStyle>;
}

/** Renglón de resumen: concepto a la izquierda y cifra a la derecha. */
export function MoneyRow({ label, value, strong, large, muted, tone, style }: Props) {
  return (
    <View style={[styles.row, style]}>
      <AppText
        weight={strong ? 'semibold' : undefined}
        style={[styles.label, !strong && styles.muted]}
      >
        {label}
      </AppText>
      <AppText
        variant={large ? 'h3' : undefined}
        weight={strong || large ? 'semibold' : undefined}
        style={[styles.value, muted && styles.muted, tone && toneStyle(tone)]}
      >
        {value}
      </AppText>
    </View>
  );
}

const toneStyle = (tone: Tone) =>
  tone === 'success' ? styles.success : tone === 'danger' ? styles.danger : styles.warning;

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
    label: { flexShrink: 1 },
    value: { textAlign: 'right', fontVariant: ['tabular-nums'] },
    muted: { color: colors.muted },
    success: { color: colors.successText },
    danger: { color: colors.dangerText },
    warning: { color: colors.warningText },
  })
);
