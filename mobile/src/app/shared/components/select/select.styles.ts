import { StyleSheet } from 'react-native';
import { colors, control, radius, themed } from '../../theme';

export const styles = themed(() =>
  StyleSheet.create({
    label: { marginBottom: 8, fontSize: 14, lineHeight: 18, color: colors.text },
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      minHeight: control.input,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
      paddingHorizontal: 14,
    },
    pill: {
      minHeight: 40,
      borderRadius: radius.pill,
      borderColor: colors.border,
      paddingHorizontal: 16,
    },
    fieldPressed: { borderColor: colors.brandText, backgroundColor: colors.sunken },
    value: { flexShrink: 1 },
    placeholder: { color: colors.subtle },
    required: { color: colors.dangerText },
    invalid: { borderColor: colors.danger },
    error: { marginTop: 6, fontSize: 13, lineHeight: 18, color: colors.dangerText },
    pillValue: { fontSize: 14 },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 48,
      borderRadius: radius.md,
      paddingHorizontal: 12,
    },
    optionPressed: { backgroundColor: colors.sunken },
    optionActive: { backgroundColor: colors.accentSoft },
    optionActiveText: { color: colors.text },
  })
);
