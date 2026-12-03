import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../core/i18n/use-t';
import { ProductView } from '../../core/models/catalog';
import { mediaUrl } from '../../core/services/api-client';
import { stockLevel } from '../../core/utils/catalog';
import { pesos } from '../../core/utils/mexico';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { Icon } from '../../shared/components/icon/icon';
import { StockMode } from '../../shared/components/product-stock-dialog/product-stock-dialog';
import { colors, radius, themed } from '../../shared/theme';

interface Props {
  product: ProductView;
  canEdit: boolean;
  canMoveStock: boolean;
  busy: boolean;
  onOpen: () => void;
  onTogglePublished: () => void;
  onStock: (mode: StockMode) => void;
}

/** Un producto en la lista: foto, precio, existencia de la sucursal y acciones rápidas. */
export function ProductRow({
  product,
  canEdit,
  canMoveStock,
  busy,
  onOpen,
  onTogglePublished,
  onStock,
}: Props) {
  const t = useT();
  const cover = mediaUrl(product.images[0]?.url);
  const level = stockLevel(product);
  const subtitle = [product.brand, product.model, product.color].filter(Boolean).join(' · ');
  const details = [t(`portal.kindsOne.${product.kind}`), subtitle, product.sku]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={product.name}
        onPress={onOpen}
        style={styles.top}
      >
        <View style={styles.photo}>
          {cover ? (
            <Image source={{ uri: cover }} style={styles.image} accessibilityLabel={product.name} />
          ) : (
            <Icon name="photo" size={28} color={colors.subtle} />
          )}
        </View>
        <View style={styles.info}>
          <View style={styles.badges}>
            <Badge
              label={t(
                product.published ? 'inventory.badges.published' : 'inventory.badges.hidden'
              )}
              tone={product.published ? 'success' : 'neutral'}
            />
            {!product.active ? (
              <Badge label={t('inventory.badges.inactive')} tone="neutral" />
            ) : null}
          </View>
          <AppText weight="semibold" numberOfLines={2}>
            {product.name}
          </AppText>
          <AppText variant="small" style={styles.muted} numberOfLines={1}>
            {details}
          </AppText>
          <AppText weight="bold" style={styles.price}>
            {pesos(product.price)}
          </AppText>
        </View>
      </Pressable>

      <View style={styles.divider} />
      {product.tracksStock ? (
        <View style={styles.stock}>
          <Figure label={t('inventory.stock.physical')} value={product.stock.quantity} />
          <Figure label={t('inventory.stock.reserved')} value={product.stock.reserved} />
          <Figure label={t('inventory.stock.available')} value={product.stock.available} />
          {level === 'out' ? (
            <Badge label={t('inventory.stock.out')} tone="danger" />
          ) : level === 'low' ? (
            <Badge label={t('inventory.stock.low')} tone="warning" />
          ) : null}
        </View>
      ) : (
        <AppText variant="small" style={styles.muted}>
          {t('inventory.noStockTracking')}
        </AppText>
      )}

      {canEdit || (canMoveStock && product.tracksStock) ? (
        <View style={styles.actions}>
          {canEdit ? (
            <Button
              size="sm"
              variant="ghost"
              label={t(
                product.published ? 'inventory.actions.unpublish' : 'inventory.actions.publish'
              )}
              disabled={busy}
              onPress={onTogglePublished}
            />
          ) : null}
          {canMoveStock && product.tracksStock ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                label={t('inventory.actions.in')}
                onPress={() => onStock('in')}
              />
              <Button
                size="sm"
                variant="secondary"
                label={t('inventory.actions.out')}
                onPress={() => onStock('out')}
              />
              <Button
                size="sm"
                variant="secondary"
                label={t('inventory.actions.count')}
                onPress={() => onStock('count')}
              />
            </>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <View>
      <AppText variant="small" style={styles.muted}>
        {label}
      </AppText>
      <AppText weight="semibold" style={styles.figure}>
        {value}
      </AppText>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: { gap: 12 },
    top: { flexDirection: 'row', gap: 14 },
    photo: {
      width: 80,
      height: 80,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      borderRadius: radius.md,
      backgroundColor: colors.surface,
    },
    image: { width: '100%', height: '100%' },
    info: { flex: 1, gap: 2 },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 2 },
    muted: { color: colors.muted },
    price: { marginTop: 2, fontVariant: ['tabular-nums'] },
    divider: { height: 1, backgroundColor: colors.border },
    stock: { flexDirection: 'row', alignItems: 'center', gap: 20 },
    figure: { fontVariant: ['tabular-nums'] },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  })
);
