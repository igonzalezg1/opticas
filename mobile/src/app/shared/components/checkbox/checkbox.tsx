import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';

interface Props {
  label: string;
  /** Línea de ayuda debajo de la etiqueta. */
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  invalid?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Casilla con etiqueta; toda la fila es tocable (mínimo 44 px de alto). */
export function Checkbox({ label, hint, checked, onChange, invalid, style }: Props) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      onPress={() => onChange(!checked)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, style]}
    >
      <View style={[styles.box, checked && styles.checked, invalid && !checked && styles.invalid]}>
        {checked ? <Icon name="check" size={16} color={colors.onBrand} /> : null}
      </View>
      <View style={styles.text}>
        <AppText weight={checked ? 'semibold' : 'regular'}>{label}</AppText>
        {hint ? (
          <AppText variant="small" style={styles.hint}>
            {hint}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
    pressed: { opacity: 0.6 },
    box: {
      width: 24,
      height: 24,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.sm - 2,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
    },
    checked: { backgroundColor: colors.brand, borderColor: colors.brand },
    invalid: { borderColor: colors.danger },
    text: { flex: 1 },
    hint: { color: colors.muted },
  })
);
