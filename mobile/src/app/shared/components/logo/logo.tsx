import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { product } from '../../../core/product/product';
import { colors, paletteMode, themed } from '../../theme';
import { AppText } from '../app-text/app-text';

interface Props {
  /** Sobre fondo oscuro (`brand`/`brandStrong`). */
  onDark?: boolean;
  /** Alto de la lente; el nombre escala con ella. */
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/** Logo provisional: una lente (anillo ámbar) con su reflejo y el nombre. */
export function Logo({ onDark = false, size = 28, style }: Props) {
  const ink = onDark || paletteMode() === 'dark' ? colors.onBrand : colors.brand;
  return (
    <View
      style={[styles.row, { gap: size * 0.36 }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={product.name}
    >
      <Svg width={size} height={size} viewBox="0 0 28 28">
        <Circle cx={14} cy={14} r={12} fill="none" stroke={colors.accent} strokeWidth={4} />
        <Circle cx={19} cy={9} r={3} fill={ink} />
      </Svg>
      <AppText weight="extrabold" style={[styles.name, { color: ink, fontSize: size * 0.86 }]}>
        {product.name}
      </AppText>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center' },
    name: { letterSpacing: -0.7 },
  })
);
