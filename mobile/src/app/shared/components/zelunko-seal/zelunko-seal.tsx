import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useT } from '../../../core/i18n/use-t';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';

interface Props {
  /** Color del símbolo y del texto (monocromo). */
  color?: string;
  style?: StyleProp<ViewStyle>;
}

/** Sello de respaldo "Un producto de Zelunko" con el símbolo monocromo. */
export function ZelunkoSeal({ color = colors.muted, style }: Props) {
  const t = useT();
  const label = `${t('shared.zelunkoSeal.before')} Zelunko`;
  return (
    <View style={[styles.seal, style]} accessible accessibilityLabel={label}>
      <Svg width={16} height={13} viewBox="-2 -2 278 230">
        <Path
          d="M52 2H248a26 26 0 0 1 24 38L172 154H116L202 56H4Z"
          fill={color}
          stroke={color}
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <Path
          d="M222 224H26a26 26 0 0 1-24-38L102 72h56L72 170h198Z"
          fill={color}
          stroke={color}
          strokeWidth={3}
          strokeLinejoin="round"
          opacity={0.7}
        />
      </Svg>
      <AppText weight="medium" style={[styles.text, { color }]}>
        {t('shared.zelunkoSeal.before')}{' '}
        <AppText weight="semibold" style={[styles.text, { color }]}>
          Zelunko
        </AppText>
      </AppText>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    seal: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    text: { fontSize: 13, lineHeight: 18 },
  })
);
