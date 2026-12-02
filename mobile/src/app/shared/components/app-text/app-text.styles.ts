import { StyleSheet } from 'react-native';
import { colors, fonts, themed } from '../../theme';

export const styles = themed(() =>
  StyleSheet.create({
    base: {
      color: colors.text,
      fontFamily: fonts.regular,
      fontSize: 15,
      lineHeight: 22,
    },
  })
);
