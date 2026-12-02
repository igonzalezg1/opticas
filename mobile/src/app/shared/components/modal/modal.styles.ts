import { StyleSheet } from 'react-native';
import { colors, fill, radius, shadow, themed, typography } from '../../theme';

export const styles = themed(() =>
  StyleSheet.create({
    root: { flex: 1 },
    scrim: { ...fill, backgroundColor: colors.scrim },
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...fill },
    panel: {
      maxHeight: '100%',
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      backgroundColor: colors.card,
      paddingHorizontal: 20,
      paddingTop: 12,
      ...shadow.raised,
    },
    grabber: {
      alignSelf: 'center',
      marginBottom: 12,
      height: 4,
      width: 36,
      borderRadius: radius.pill,
      backgroundColor: colors.borderStrong,
    },
    close: {
      position: 'absolute',
      top: 16,
      right: 12,
      zIndex: 1,
      height: 36,
      width: 36,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
    },
    title: { ...typography.h2, marginBottom: 20, paddingRight: 48, color: colors.text },
  })
);
