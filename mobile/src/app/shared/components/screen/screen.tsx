import { ReactNode, useEffect, useRef } from 'react';
import { Animated, StyleSheet, StyleProp, useAnimatedValue, ViewStyle } from 'react-native';
import { colors, duration, ease, prefersReducedMotion, themed } from '../../theme';

interface Props {
  /** Fondo de la pantalla: blanco o `surface`. */
  tone?: 'bg' | 'surface';
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Contenedor de cada pantalla. Entra con opacidad 0 → 1 y 12 px hacia arriba (350 ms) la primera
 * vez que se monta; con "reducir movimiento" aparece directo.
 */
export function Screen({ tone = 'bg', style, children }: Props) {
  const reduce = useRef(prefersReducedMotion()).current;
  const progress = useAnimatedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) return;
    Animated.timing(progress, {
      toValue: 1,
      duration: duration.enter,
      easing: ease,
      useNativeDriver: true,
    }).start();
  }, [progress, reduce]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [12, 0],
  });
  return (
    <Animated.View
      style={[
        styles.screen,
        { backgroundColor: colors[tone] },
        style,
        { opacity: progress, transform: [{ translateY }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({ screen: { flex: 1 } }));
