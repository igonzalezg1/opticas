import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import { colors } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';
import { styles } from './segmented.styles';

interface Option<T> {
  value: T;
  label: string;
  icon?: string;
}

interface Props<T> {
  options: readonly Option<T>[];
  /** `null`: ninguna opción elegida todavía. */
  value: T | null;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  small = false,
  style,
}: Props<T>) {
  return (
    <View
      style={[styles.track, style]}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map((option) => {
        const active = option.value === value;
        const color = active ? colors.text : colors.muted;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.option, small && styles.optionSmall, active && styles.active]}
            onPress={() => onChange(option.value)}
          >
            {option.icon ? <Icon name={option.icon} size={16} color={color} /> : null}
            <AppText
              weight={active ? 'semibold' : 'regular'}
              numberOfLines={1}
              style={[styles.label, small && styles.labelSmall, { color }]}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
