import { Pressable, StyleSheet } from 'react-native';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';

interface Props {
  label: string;
  selected: boolean;
  onPress: () => void;
}

/** Filtro de encendido y apagado, como «Publicados» o «Por resurtir». */
export function ProductChip({ label, selected, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.selected]}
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

const styles = themed(() =>
  StyleSheet.create({
    chip: {
      minHeight: 36,
      justifyContent: 'center',
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
      paddingHorizontal: 14,
    },
    selected: { borderColor: colors.brand, backgroundColor: colors.brand },
    label: { fontSize: 14, color: colors.text },
    labelSelected: { color: colors.onBrand },
  })
);
