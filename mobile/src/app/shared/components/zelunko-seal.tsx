import { Linking, Pressable, StyleSheet, Text } from 'react-native';
import { product } from '../../core/product/product';

/** Sello de respaldo de la marca madre: «Un producto de Zelunko». */
export function ZelunkoSeal({ color }: { color: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => Linking.openURL('https://zelunko.com')}
      hitSlop={12}
    >
      <Text style={[styles.text, { color }]}>
        {product.seal} <Text style={styles.strong}>Zelunko</Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 13, opacity: 0.8 },
  strong: { fontWeight: '600' },
});
