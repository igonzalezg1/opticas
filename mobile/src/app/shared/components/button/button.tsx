import { Animated, Pressable, StyleProp, useAnimatedValue, ViewStyle } from 'react-native';
import { duration, ease, useReduceMotion } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';
import { ButtonVariant, styles, variants } from './button.styles';

interface Props {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  icon?: string;
  trailingIcon?: string;
  disabled?: boolean;
  pill?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Botón de 52 px (40 el chico), radio 12 y escala 0.97 al presionar. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  trailingIcon,
  disabled = false,
  pill = false,
  style,
  accessibilityLabel,
}: Props) {
  const look = variants[variant];
  const iconSize = size === 'sm' ? 16 : 20;
  const scale = usePressScale();

  return (
    <Animated.View style={[{ transform: [{ scale: scale.value }] }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        onPressIn={scale.pressIn}
        onPressOut={scale.pressOut}
        style={({ pressed }) => [
          styles.base,
          styles[size],
          look.container,
          pressed && look.pressed,
          pill && styles.pill,
          disabled && styles.disabled,
        ]}
      >
        {icon ? <Icon name={icon} size={iconSize} color={look.color} /> : null}
        <AppText
          weight="semibold"
          style={[size === 'sm' ? styles.smallLabel : styles.label, { color: look.color }]}
        >
          {label}
        </AppText>
        {trailingIcon ? <Icon name={trailingIcon} size={16} color={look.color} /> : null}
      </Pressable>
    </Animated.View>
  );
}

/** Escala 0.97 al presionar (120 ms) y regreso (180 ms). Se reutiliza en tarjetas tocables. */
export function usePressScale(to = 0.97) {
  const value = useAnimatedValue(1);
  const reduce = useReduceMotion();
  const animate = (toValue: number, time: number) => {
    if (reduce) return;
    Animated.timing(value, {
      toValue,
      duration: time,
      easing: ease,
      useNativeDriver: true,
    }).start();
  };
  return {
    value,
    pressIn: () => animate(to, duration.pressIn),
    pressOut: () => animate(1, duration.pressOut),
  };
}
