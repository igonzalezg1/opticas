import { ReactNode, useEffect, useRef } from 'react';
import { Animated, StyleProp, useAnimatedValue, ViewStyle } from 'react-native';
import { duration as durations, ease, prefersReducedMotion, staggerDelay } from '../../theme';

interface Props {
  /** Milisegundos de espera antes de entrar. */
  delay?: number;
  /** Posición en una lista: escalona 50 ms por elemento, hasta 6. Tiene prioridad sobre `delay`. */
  index?: number;
  /** Desplazamiento inicial hacia abajo, en px. */
  offset?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Entrada única: opacidad 0 → 1 y sube `offset` px con la curva del sistema.
 * Con "reducir movimiento" aparece directo.
 */
export function Reveal({
  delay = 0,
  index,
  offset = 12,
  duration = durations.list,
  style,
  children,
}: Props) {
  const reduce = useRef(prefersReducedMotion()).current;
  const progress = useAnimatedValue(reduce ? 1 : 0);
  const wait = index === undefined ? delay : staggerDelay(index);

  useEffect(() => {
    if (reduce) return;
    Animated.timing(progress, {
      toValue: 1,
      duration,
      delay: wait,
      easing: ease,
      useNativeDriver: true,
    }).start();
  }, [progress, wait, duration, reduce]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [offset, 0],
  });
  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

/** Elemento de una lista escalonada (50 ms entre elementos, máximo 6; el resto entra junto). */
export function Stagger({
  index,
  style,
  children,
}: {
  index: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <Reveal index={index} style={style}>
      {children}
    </Reveal>
  );
}
