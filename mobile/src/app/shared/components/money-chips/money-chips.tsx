import { Pressable, ScrollView, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';

interface Option<T> {
  value: T;
  label: string;
}

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}

export function MoneyChip({ label, selected, onPress, disabled }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, selected && styles.selected, disabled && styles.disabled]}
    >
      <AppText
        weight={selected ? 'semibold' : 'medium'}
        style={[styles.label, selected && styles.labelSelected]}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

interface Props<T> {
  options: readonly Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Filtros de una sola elección: en fila con desplazamiento o en varias líneas. */
export function MoneyChips<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  scroll = false,
  style,
}: Props<T>) {
  const chips = options.map((option) => (
    <MoneyChip
      key={option.value}
      label={option.label}
      selected={option.value === value}
      onPress={() => onChange(option.value)}
    />
  ));
  if (scroll) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityLabel={accessibilityLabel}
        contentContainerStyle={styles.scroll}
        style={style}
      >
        {chips}
      </ScrollView>
    );
  }
  return (
    <View accessibilityLabel={accessibilityLabel} style={[styles.wrap, style]}>
      {chips}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    scroll: { flexDirection: 'row', gap: 8 },
    chip: {
      minHeight: 40,
      justifyContent: 'center',
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
      paddingHorizontal: 14,
    },
    selected: { borderColor: colors.brand, backgroundColor: colors.brand },
    disabled: { opacity: 0.5 },
    label: { fontSize: 14, color: colors.text },
    labelSelected: { color: colors.onBrand },
  })
);
