import { Text, TextProps } from 'react-native';
import { fonts, FontWeight, typography, TypeVariant } from '../../theme';
import { styles } from './app-text.styles';

interface Props extends TextProps {
  /** Estilo de la escala tipográfica (display, h1, h2, h3, bodyLg, body, small, overline). */
  variant?: TypeVariant;
  /** Fuerza el peso; si no se indica se usa el de la variante (o regular). */
  weight?: FontWeight;
}

export function AppText({ variant, weight, style, ...rest }: Props) {
  return (
    <Text
      {...rest}
      style={[
        styles.base,
        variant ? typography[variant] : null,
        weight ? { fontFamily: fonts[weight] } : null,
        style,
      ]}
    />
  );
}
