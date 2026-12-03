import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tCount } from '../../core/i18n/i18n';
import { useT } from '../../core/i18n/use-t';
import { PRODUCT_KINDS, ProductKind, ProductView } from '../../core/models/catalog';
import { Branch } from '../../core/models/models';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { catalogApi } from '../../core/services/catalog-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { useLiveRefresh } from '../../core/services/live-refresh';
import { usePaged } from '../../core/services/use-paged';
import { apiErrorMessage } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { ProductChip } from '../../shared/components/product-chip/product-chip';
import {
  ProductStockDialog,
  StockChange,
  StockMode,
} from '../../shared/components/product-stock-dialog/product-stock-dialog';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';
import { ProductRow } from './product-row';

const PAGE_SIZE = 20;
const ALL_KINDS = '';

/** Lo que hay en cada sucursal: búsqueda, filtros, por resurtir y acciones rápidas de existencia. */
export function InventoryPage() {
  const t = useT();
  const toasts = useToasts();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const canEdit = user?.role === 'owner';
  const canMoveStock = ['owner', 'seller'].includes(user?.role ?? '');
  const lockedBranch = user?.branchId != null;

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<ProductKind | typeof ALL_KINDS>(ALL_KINDS);
  const [onlyPublished, setOnlyPublished] = useState(false);
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [overrides, setOverrides] = useState<Record<number, Partial<ProductView>>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [dialogMode, setDialogMode] = useState<StockMode | null>(null);
  const [dialogProduct, setDialogProduct] = useState<ProductView | null>(null);

  useEffect(() => {
    api
      .branches()
      .then((loaded) => {
        const active = loaded.filter((branch) => branch.active);
        setBranches(active);
        setBranchId(user?.branchId ?? active[0]?.id ?? null);
      })
      .catch((reason: unknown) => setLoadError(apiErrorMessage(reason)))
      .finally(() => setReady(true));
  }, [user?.branchId]);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const fetchPage = useCallback(
    (page: number) => {
      if (!ready) return Promise.resolve({ items: [], total: 0, page: 1, limit: PAGE_SIZE });
      return catalogApi.products({
        q: search || undefined,
        kind: kind || undefined,
        published: onlyPublished ? true : undefined,
        lowStock: onlyLowStock ? true : undefined,
        branchId: branchId ?? undefined,
        limit: PAGE_SIZE,
        page,
      });
    },
    [ready, search, kind, onlyPublished, onlyLowStock, branchId]
  );
  const list = usePaged(fetchPage);

  useEffect(() => setOverrides({}), [fetchPage]);

  const refreshLowStock = useCallback(() => {
    if (!ready) return;
    catalogApi
      .lowStock(branchId ?? undefined)
      .then((items) => setLowStockCount(items.length))
      .catch(() => setLowStockCount(0));
  }, [ready, branchId]);

  useEffect(refreshLowStock, [refreshLowStock]);

  const { refreshAll } = list;
  useLiveRefresh(
    ['stock.updated'],
    () => {
      refreshAll();
      refreshLowStock();
    },
    (event) => branchId === null || event.branchId === branchId
  );

  const items = useMemo(
    () => list.items.map((item) => ({ ...item, ...overrides[item.id] })),
    [list.items, overrides]
  );
  const hasFilters = !!(search || kind || onlyPublished || onlyLowStock);
  const loading = !ready || list.loading;

  const clearFilters = () => {
    setSearchText('');
    setSearch('');
    setKind(ALL_KINDS);
    setOnlyPublished(false);
    setOnlyLowStock(false);
  };

  const patch = (id: number, changes: Partial<ProductView>) =>
    setOverrides((current) => ({ ...current, [id]: { ...current[id], ...changes } }));

  const togglePublished = async (product: ProductView) => {
    if (busyId !== null) return;
    setBusyId(product.id);
    try {
      const updated = await catalogApi.updateProduct(product.id, { published: !product.published });
      patch(product.id, { published: updated.published });
      toasts.success(
        t(updated.published ? 'inventory.toasts.published' : 'inventory.toasts.unpublished')
      );
    } catch (reason) {
      toasts.error(apiErrorMessage(reason));
    } finally {
      setBusyId(null);
    }
  };

  const onStockSaved = (change: StockChange) => {
    const product = dialogProduct;
    setDialogMode(null);
    if (!product) return;
    const mine = change.results.find((result) => result.branchId === branchId);
    if (mine) {
      patch(product.id, {
        stock: {
          branchId: mine.branchId,
          quantity: mine.quantity,
          reserved: mine.reserved,
          available: mine.available,
          minQuantity: mine.minQuantity,
        },
      });
    }
    toasts.success(
      t(change.mode === 'transfer' ? 'inventory.toasts.transferred' : 'inventory.toasts.stockSaved')
    );
    refreshLowStock();
  };

  const openStock = (product: ProductView, mode: StockMode) => {
    setDialogProduct(product);
    setDialogMode(mode);
  };

  const header = (
    <View style={styles.header}>
      <ErrorNote message={loadError} />
      <View style={styles.shortcuts}>
        <Button
          size="sm"
          variant="secondary"
          icon="arrows-right-left"
          label={t('inventory.movements')}
          onPress={() => navigation.navigate('InventoryMovements', {})}
        />
        {canEdit ? (
          <Button
            size="sm"
            variant="dark"
            icon="plus"
            label={t('inventory.newProduct')}
            onPress={() => navigation.navigate('Product', {})}
          />
        ) : null}
      </View>
      {lowStockCount > 0 && !onlyLowStock ? (
        <Card style={styles.lowStock}>
          <AppText style={styles.lowStockText}>
            {tCount('inventory.lowStockNote', lowStockCount)}
          </AppText>
          <Button
            size="sm"
            variant="secondary"
            label={t('inventory.seeLowStock')}
            onPress={() => setOnlyLowStock(true)}
          />
        </Card>
      ) : null}
      <TextField
        icon="magnifying-glass"
        placeholder={t('inventory.search')}
        accessibilityLabel={t('common.search')}
        maxLength={80}
        returnKeyType="search"
        autoCorrect={false}
        value={searchText}
        onChangeText={setSearchText}
      />
      <View style={styles.filters}>
        <Select
          pill
          label={t('inventory.filters.kind')}
          value={kind}
          options={[
            { value: ALL_KINDS, label: t('inventory.filters.allKinds') },
            ...PRODUCT_KINDS.map((item) => ({ value: item, label: t(`portal.kinds.${item}`) })),
          ]}
          onChange={setKind}
        />
        {branches.length > 1 && !lockedBranch ? (
          <Select
            pill
            label={t('inventory.filters.branch')}
            value={branchId}
            options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
            onChange={setBranchId}
          />
        ) : null}
      </View>
      <View style={styles.chips}>
        <ProductChip
          label={t('inventory.filters.published')}
          selected={onlyPublished}
          onPress={() => setOnlyPublished(!onlyPublished)}
        />
        <ProductChip
          label={t('inventory.filters.lowStock')}
          selected={onlyLowStock}
          onPress={() => setOnlyLowStock(!onlyLowStock)}
        />
      </View>
      <ErrorNote message={list.error} />
    </View>
  );

  const empty = loading ? (
    <View style={styles.skeletons}>
      {[1, 2, 3, 4].map((n) => (
        <Skeleton key={n} style={styles.skeleton} />
      ))}
    </View>
  ) : list.error ? null : (
    <Card style={styles.empty}>
      <AppText variant="h3">
        {t(hasFilters ? 'inventory.emptyFiltered' : 'inventory.empty')}
      </AppText>
      <AppText style={styles.muted}>
        {t(hasFilters ? 'inventory.emptyFilteredText' : 'inventory.emptyText')}
      </AppText>
      {hasFilters ? (
        <Button variant="secondary" label={t('inventory.clearFilters')} onPress={clearFilters} />
      ) : canEdit ? (
        <Button
          variant="dark"
          label={t('inventory.newProduct')}
          onPress={() => navigation.navigate('Product', {})}
        />
      ) : null}
    </Card>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('inventory.title')} subtitle={t('inventory.lead')} />
        <FlatList
          data={loading ? [] : items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={empty ?? undefined}
          ItemSeparatorComponent={Separator}
          renderItem={({ item }) => (
            <ProductRow
              product={item}
              canEdit={canEdit}
              canMoveStock={canMoveStock}
              busy={busyId === item.id}
              onOpen={() => navigation.navigate('Product', { id: item.id })}
              onTogglePublished={() => togglePublished(item)}
              onStock={(mode) => openStock(item, mode)}
            />
          )}
          ListFooterComponent={
            list.loadingMore ? (
              <ActivityIndicator style={styles.more} color={colors.brandText} />
            ) : undefined
          }
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.5}
          refreshing={list.refreshing}
          onRefresh={() => {
            list.refresh();
            refreshLowStock();
          }}
        />
        {dialogProduct ? (
          <ProductStockDialog
            mode={dialogMode}
            productId={dialogProduct.id}
            productName={dialogProduct.name}
            branches={branches}
            branchId={branchId}
            lockedBranch
            stocks={[{ ...dialogProduct.stock, ...overrides[dialogProduct.id]?.stock }]}
            onSaved={onStockSaved}
            onClose={() => setDialogMode(null)}
          />
        ) : null}
      </SafeAreaView>
    </Screen>
  );
}

const Separator = () => <View style={styles.separator} />;

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40 },
    header: { gap: 12, marginBottom: 16 },
    shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    lowStock: {
      gap: 10,
      borderColor: colors.warning,
      backgroundColor: colors.warningSoft,
    },
    lowStockText: { color: colors.warningText },
    filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    separator: { height: 12 },
    skeletons: { gap: 12 },
    skeleton: { height: 168, borderRadius: radius.lg },
    empty: { gap: 12 },
    muted: { color: colors.muted },
    more: { marginVertical: 20 },
  })
);
