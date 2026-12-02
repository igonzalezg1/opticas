import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { MovementView } from '../../../core/models/catalog';
import { sessionWhen } from '../../../core/utils/dates';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Badge } from '../badge/badge';

interface Props {
  movement: MovementView;
  timezone: string;
  /** Con el nombre del producto y de la sucursal, como en la bitácora; sin él, como en un producto. */
  branchName?: string;
  onOpenProduct?: () => void;
}

/** Una línea de la bitácora de inventario: tipo, cuándo, quién, nota y piezas con signo. */
export function ProductMovementRow({ movement, timezone, branchName, onOpenProduct }: Props) {
  const t = useT();
  const when = sessionWhen(movement.createdAt, timezone);
  const parts = [when];
  if (branchName !== undefined) {
    parts.push(branchName);
    parts.push(
      movement.user
        ? t('inventory.movementsPage.by', { name: movement.user.name })
        : t('inventory.movementsPage.unknownUser')
    );
  }
  if (movement.note) parts.push(movement.note);
  const signed = movement.quantity > 0 ? `+${movement.quantity}` : String(movement.quantity);

  return (
    <View style={styles.row}>
      <View style={styles.text}>
        {onOpenProduct ? (
          <View style={styles.title}>
            <Badge label={t(`inventory.types.${movement.type}`)} tone="neutral" />
            <Pressable accessibilityRole="button" onPress={onOpenProduct} style={styles.product}>
              <AppText weight="semibold" numberOfLines={1}>
                {movement.product.name}
              </AppText>
            </Pressable>
          </View>
        ) : (
          <AppText weight="semibold">{t(`inventory.types.${movement.type}`)}</AppText>
        )}
        <AppText variant="small" style={styles.muted} numberOfLines={onOpenProduct ? 3 : 1}>
          {parts.join(' · ')}
        </AppText>
      </View>
      <AppText
        weight="bold"
        style={[
          styles.quantity,
          movement.quantity < 0 && styles.negative,
          movement.quantity > 0 && styles.positive,
        ]}
      >
        {signed}
      </AppText>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 14 },
    text: { flex: 1, gap: 4 },
    title: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    product: { flexShrink: 1 },
    muted: { color: colors.muted },
    quantity: { fontSize: 18, fontVariant: ['tabular-nums'] },
    negative: { color: colors.dangerText },
    positive: { color: colors.successText },
  })
);
