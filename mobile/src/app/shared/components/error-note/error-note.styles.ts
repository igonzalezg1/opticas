import { StyleSheet } from 'react-native';
import { colors, radius, themed } from '../../theme';

export const styles = themed(() =>
  StyleSheet.create({
    box: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.dangerLine,
      backgroundColor: colors.dangerSoft,
      padding: 12,
    },
    text: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.dangerText },
  })
);
