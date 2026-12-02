import { StyleSheet } from 'react-native';
import { alpha, colors, control, fonts, radius, themed } from '../../theme';

export const styles = themed(() =>
  StyleSheet.create({
    label: { marginBottom: 8, fontSize: 14, lineHeight: 18, color: colors.text },
    hint: { fontSize: 13, color: colors.muted },
    required: { fontSize: 14, color: colors.dangerText },
    // El anillo de foco (3 px del acento al 25 %) envuelve al campo sin moverlo.
    ring: {
      margin: -3,
      borderRadius: radius.md + 3,
      borderWidth: 3,
      borderColor: 'transparent',
    },
    ringFocused: { borderColor: alpha(colors.accent, 0.25) },
    field: {
      minHeight: control.input,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: colors.text,
      fontFamily: fonts.regular,
      fontSize: 16,
    },
    multiline: { minHeight: 104, textAlignVertical: 'top' },
    focused: { borderColor: colors.brandText },
    invalid: { borderColor: colors.danger },
    withIcon: { paddingLeft: 46 },
    withTrailing: { paddingRight: 52 },
    icon: { position: 'absolute', left: 14, top: 0, bottom: 0, justifyContent: 'center' },
    // 48 × 48: el área táctil mínima, pegada al borde derecho del campo.
    trailing: {
      position: 'absolute',
      right: 0,
      top: 0,
      bottom: 0,
      width: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },
    error: {
      marginTop: 6,
      fontSize: 13,
      lineHeight: 18,
      color: colors.dangerText,
    },
  })
);
