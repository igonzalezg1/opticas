import { StyleSheet, Text, View } from 'react-native';
import { product } from '../../core/product/product';
import { colors } from '../theme/colors';

/** Logo provisional: una lente con su reflejo y el nombre. */
export function Logo({ onDark = false }: { onDark?: boolean }) {
  const ink = onDark ? colors.onBrand : colors.brand;
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel={product.name}>
      <View style={styles.lens}>
        <View style={[styles.glint, { backgroundColor: ink }]} />
      </View>
      <Text style={[styles.name, { color: ink }]}>{product.name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lens: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 4,
    borderColor: colors.accent,
  },
  glint: { position: 'absolute', top: 2, right: 2, width: 6, height: 6, borderRadius: 3 },
  name: { fontSize: 24, fontWeight: '800', letterSpacing: -0.7 },
});
