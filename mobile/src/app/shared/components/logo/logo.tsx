import { Image, ImageStyle, StyleProp } from 'react-native';
import { product } from '../../../core/product/product';
import { paletteMode } from '../../theme';

const LOGOS = {
  light: require('../../../../assets/img/logo-on-light.webp'),
  dark: require('../../../../assets/img/logo-on-dark.webp'),
};
const RATIO = 486 / 126;

interface Props {
  /** Sobre fondo oscuro (`brand`/`brandStrong`). */
  onDark?: boolean;
  /** Alto del logo; el ancho sale de su proporción. */
  size?: number;
  style?: StyleProp<ImageStyle>;
}

export function Logo({ onDark = false, size = 32, style }: Props) {
  return (
    <Image
      source={onDark || paletteMode() === 'dark' ? LOGOS.dark : LOGOS.light}
      style={[{ height: size, width: size * RATIO }, style]}
      resizeMode="contain"
      accessible
      accessibilityLabel={product.name}
    />
  );
}
