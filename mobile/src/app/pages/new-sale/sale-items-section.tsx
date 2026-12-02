import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { t } from '../../core/i18n/i18n';
import { PRODUCT_KINDS, ProductView } from '../../core/models/catalog';
import { ProductKind } from '../../core/models/money';
import { moneyApi } from '../../core/services/money-api';
import { apiErrorStatus } from '../../core/utils/format';
import { pesos } from '../../core/utils/mexico';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { CartLine, cartLineFromProduct } from '../../core/utils/sales';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { MoneyAmountField } from '../../shared/components/money-amount-field/money-amount-field';
import { Select } from '../../shared/components/select/select';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, radius, themed } from '../../shared/theme';
import { newLineKey, SaleLine } from './sale-line';

interface Props {
  branchId: number | null;
  lines: CartLine[];
  onChange: (update: (lines: CartLine[]) => CartLine[]) => void;
}

const emptyFree = () => ({
  kind: 'lens' as ProductKind,
  description: '',
  unitPrice: null as number | null,
  quantity: 1 as number | null,
});

/** Partidas de la venta: búsqueda o código tecleado, partida libre y el carrito. */
export function SaleItemsSection({ branchId, lines, onChange }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ProductView[]>([]);
  const [searching, setSearching] = useState(false);
  const [note, setNote] = useState('');
  const [freeOpen, setFreeOpen] = useState(false);
  const [free, setFree] = useState(emptyFree());
  const generation = useRef(0);
  const skipSearch = useRef(false);

  const search = async (text: string): Promise<ProductView[]> => {
    const current = ++generation.current;
    try {
      const page = await moneyApi.searchProducts(text, branchId ?? undefined);
      if (current !== generation.current) return [];
      setResults(page.items);
      setNote(page.items.length ? '' : t('sales.pos.items.noResults'));
      return page.items;
    } catch (reason) {
      if (current === generation.current) setNote(moneyErrorMessage(reason));
      return [];
    } finally {
      if (current === generation.current) setSearching(false);
    }
  };

  useEffect(() => {
    if (skipSearch.current) {
      skipSearch.current = false;
      return;
    }
    const text = query.trim();
    setNote('');
    if (text.length < 2) {
      generation.current++;
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(() => search(text), 250);
    return () => clearTimeout(timer);
    // `search` solo depende de la sucursal y del texto, que ya disparan el efecto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, branchId]);

  const addProduct = (product: ProductView) => {
    onChange((current) => {
      const same = current.find(
        (line) => line.productId === product.id && !Object.keys(line.lensDetail).length
      );
      if (same) {
        return current.map((line) =>
          line.key === same.key ? { ...line, quantity: line.quantity + 1 } : line
        );
      }
      return [...current, cartLineFromProduct(product, newLineKey())];
    });
    skipSearch.current = true;
    generation.current++;
    setQuery('');
    setResults([]);
    setNote('');
    setSearching(false);
  };

  const onEnter = async () => {
    const text = query.trim();
    if (!text) return;
    setSearching(true);
    try {
      addProduct(await moneyApi.lookupProduct(text, branchId ?? undefined));
      return;
    } catch (reason) {
      if (apiErrorStatus(reason) !== 404) {
        setSearching(false);
        setNote(moneyErrorMessage(reason));
        return;
      }
    }
    const found = await search(text);
    if (found.length === 1) addProduct(found[0]);
    else if (!found.length) setNote(t('sales.pos.items.notFound', { code: text }));
  };

  const addFree = () => {
    const price = free.unitPrice ?? 0;
    if (!free.description.trim() || price <= 0) return;
    onChange((current) => [
      ...current,
      {
        key: newLineKey(),
        productId: null,
        kind: free.kind,
        description: free.description.trim(),
        sku: null,
        quantity: Math.max(1, Math.floor(free.quantity || 1)),
        unitPrice: price,
        discount: 0,
        lensDetail: {},
        available: null,
      },
    ]);
    setFree(emptyFree());
    setFreeOpen(false);
  };

  const patchLine = (key: string, changes: Partial<CartLine>) =>
    onChange((current) =>
      current.map((line) => (line.key === key ? { ...line, ...changes } : line))
    );
  const removeLine = (key: string) =>
    onChange((current) => current.filter((line) => line.key !== key));

  return (
    <View style={styles.box}>
      <TextField
        label={t('sales.pos.items.searchLabel')}
        icon="qr-code"
        placeholder={t('sales.pos.items.search')}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={() => onEnter()}
        trailing={
          searching ? <AppText variant="small">{t('sales.pos.items.searching')}</AppText> : null
        }
      />
      {note ? (
        <AppText accessibilityLiveRegion="polite" style={styles.muted}>
          {note}
        </AppText>
      ) : null}
      {results.map((product) => (
        <Pressable
          key={product.id}
          accessibilityRole="button"
          accessibilityLabel={product.name}
          onPress={() => addProduct(product)}
          style={({ pressed }) => [styles.result, pressed && styles.pressed]}
        >
          <View style={styles.resultText}>
            <AppText weight="semibold" numberOfLines={1}>
              {product.name}
            </AppText>
            <AppText variant="small" numberOfLines={1} style={styles.muted}>
              {t(`sales.kinds.${product.kind}`)}
              {product.sku ? ` · ${product.sku}` : ''}
              {product.tracksStock
                ? ` · ${
                    product.stock.available > 0
                      ? t('sales.pos.items.stock', { count: product.stock.available })
                      : t('sales.pos.items.stockNone')
                  }`
                : ''}
            </AppText>
          </View>
          <AppText weight="semibold">{pesos(product.price)}</AppText>
        </Pressable>
      ))}

      {freeOpen ? (
        <View style={styles.free}>
          <View>
            <AppText weight="semibold">{t('sales.pos.items.freeTitle')}</AppText>
            <AppText variant="small" style={styles.muted}>
              {t('sales.pos.items.freeHint')}
            </AppText>
          </View>
          <Select
            label={t('sales.pos.items.freeKind')}
            value={free.kind}
            options={PRODUCT_KINDS.map((kind) => ({
              value: kind,
              label: t(`sales.kinds.${kind}`),
            }))}
            onChange={(kind) => setFree({ ...free, kind })}
          />
          <TextField
            label={t('sales.pos.items.freeDescription')}
            placeholder={t('sales.pos.items.freeDescriptionPlaceholder')}
            maxLength={200}
            value={free.description}
            onChangeText={(description) => setFree({ ...free, description })}
          />
          <View style={styles.pair}>
            <MoneyAmountField
              label={t('sales.pos.items.freePrice')}
              value={free.unitPrice}
              onChange={(unitPrice) => setFree({ ...free, unitPrice })}
              containerStyle={styles.half}
            />
            <MoneyAmountField
              integer
              label={t('sales.pos.items.freeQuantity')}
              value={free.quantity}
              onChange={(quantity) => setFree({ ...free, quantity })}
              containerStyle={styles.half}
            />
          </View>
          <View style={styles.actions}>
            <Button
              size="sm"
              variant="dark"
              label={t('sales.pos.items.freeAdd')}
              disabled={!free.description.trim() || !(free.unitPrice && free.unitPrice > 0)}
              onPress={addFree}
            />
            <Button
              size="sm"
              variant="ghost"
              label={t('common.cancel')}
              onPress={() => setFreeOpen(false)}
            />
          </View>
        </View>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          icon="plus"
          label={t('sales.pos.items.addFree')}
          onPress={() => setFreeOpen(true)}
        />
      )}

      {lines.length ? (
        lines.map((line) => (
          <SaleLine
            key={line.key}
            line={line}
            lines={lines}
            onPatch={patchLine}
            onRemove={removeLine}
          />
        ))
      ) : (
        <View style={styles.empty}>
          <AppText style={styles.muted}>{t('sales.pos.items.empty')}</AppText>
        </View>
      )}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 12 },
    muted: { color: colors.muted },
    result: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    pressed: { backgroundColor: colors.surface },
    resultText: { flex: 1, gap: 2 },
    free: {
      gap: 12,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 14,
    },
    pair: { flexDirection: 'row', gap: 12 },
    half: { flex: 1 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    empty: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.borderStrong,
      padding: 16,
    },
  })
);
