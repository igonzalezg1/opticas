import { StyleSheet } from 'react-native';
import { colors, radius, shadow, themed } from '../../theme';

export const styles = themed(() =>
  StyleSheet.create({
    host: { position: 'absolute', left: 16, right: 16, gap: 12 },
    toast: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      borderLeftWidth: 4,
      backgroundColor: colors.card,
      padding: 16,
      ...shadow.raised,
    },
    message: { flex: 1, fontSize: 14, lineHeight: 20 },
  })
);
