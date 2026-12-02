import { StyleSheet } from 'react-native';
import { colors, radius, themed } from '../../theme';

export const styles = themed(() =>
  StyleSheet.create({
    block: {
      overflow: 'hidden',
      borderRadius: radius.md,
      backgroundColor: colors.sunken,
    },
    shine: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 120 },
  })
);
