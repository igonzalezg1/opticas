import { StyleSheet } from 'react-native';
import { colors, radius, themed } from '../../theme';

export const styles = themed(() =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 4,
    },
    option: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 40,
      borderRadius: 9,
      paddingHorizontal: 8,
      paddingVertical: 8,
    },
    optionSmall: { minHeight: 32, paddingVertical: 6 },
    active: {
      backgroundColor: colors.card,
      shadowColor: '#101828',
      shadowOpacity: 0.08,
      shadowRadius: 3,
      shadowOffset: { width: 0, height: 1 },
      elevation: 1,
    },
    label: { fontSize: 14 },
    labelSmall: { fontSize: 13 },
  })
);
