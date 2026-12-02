import { ReactNode } from 'react';
import { Animated, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius, shadow, themed } from '../../theme';
import { usePressScale } from '../button/button';

interface Props {
  /** Si se indica, la tarjeta es tocable y responde con escala 0.97. */
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Sin relleno interno, para tarjetas con imagen a sangre. */
  flush?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** Tarjeta: blanco, borde 1 px, radio 16 y sombra neutra baja. */
export function Card({ onPress, accessibilityLabel, flush = false, style, children }: Props) {
  const scale = usePressScale(0.98);
  const body = [styles.card, !flush && styles.padded, style];

  if (!onPress) return <View style={body}>{children}</View>;
  return (
    <Animated.View style={{ transform: [{ scale: scale.value }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        onPressIn={scale.pressIn}
        onPressOut={scale.pressOut}
        style={body}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** Se lee al construir estilos para que tome la paleta del modo activo. */
export const cardStyle = () =>
  ({
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    ...shadow.card,
  } as const);

const styles = themed(() =>
  StyleSheet.create({
    card: cardStyle(),
    padded: { padding: 16 },
  })
);
