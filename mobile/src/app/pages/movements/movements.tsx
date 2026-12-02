import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../core/i18n/use-t';
import {
  MovementView,
  ProductView,
  STOCK_MOVEMENT_TYPES,
  StockMovementType,
} from '../../core/models/catalog';
import { Branch } from '../../core/models/models';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { catalogApi } from '../../core/services/catalog-api';
import { RootStackParamList } from '../../core/services/navigation';
import { usePaged } from '../../core/services/use-paged';
import { AppText } from '../../shared/components/app-text/app-text';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { ProductMovementRow } from '../../shared/components/product-movement-row/product-movement-row';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';
import type { CatalogParamList } from '../catalog.routes';

const PAGE_SIZE = 30;
const ALL_BRANCHES = 0;
const ALL_TYPES = '';
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** La bitácora de entradas, salidas, ventas y apartados, con filtros. */
export function MovementsPage() {
  const t = useT();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const initialProductId =
    useRoute<RouteProp<CatalogParamList, 'InventoryMovements'>>().params?.productId;
  const lockedBranch = user?.branchId != null;

  const [branches, setBranches] = useState<Branch[]>([]);
  const [ready, setReady] = useState(false);
  const [branchId, setBranchId] = useState(user?.branchId ?? ALL_BRANCHES);
  const [type, setType] = useState<StockMovementType | typeof ALL_TYPES>(ALL_TYPES);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [productId, setProductId] = useState<number | null>(initialProductId ?? null);
  const [productName, setProductName] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [suggestions, setSuggestions] = useState<ProductView[]>([]);

  useEffect(() => {
    (async () => {
      try {
        setBranches(await api.branches());
        if (initialProductId) setProductName((await catalogApi.product(initialProductId)).name);
      } catch {
        setProductId(null);
      } finally {
        setReady(true);
      }
    })();
  }, [initialProductId]);

  useEffect(() => {
    const value = productQuery.trim();
    if (value.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      catalogApi
        .products({ q: value, limit: 6 })
        .then((page) => setSuggestions(page.items))
        .catch(() => setSuggestions([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [productQuery]);

  const fetchPage = useCallback(
    (page: number) => {
      if (!ready) return Promise.resolve({ items: [], total: 0, page: 1, limit: PAGE_SIZE });
      return catalogApi.movements({
        branchId: branchId || undefined,
        type: type || undefined,
        from: DAY.test(from) ? from : undefined,
        to: DAY.test(to) ? to : undefined,
        productId: productId ?? undefined,
        limit: PAGE_SIZE,
        page,
      });
    },
    [ready, branchId, type, from, to, productId]
  );
  const list = usePaged(fetchPage);

  const timezones = useMemo(
    () => new Map(branches.map((branch) => [branch.id, branch.timezone])),
    [branches]
  );
  const branchName = (id: number) => branches.find((branch) => branch.id === id)?.name ?? '';
  const loading = !ready || list.loading;

  const pickProduct = (product: ProductView) => {
    setProductId(product.id);
    setProductName(product.name);
    setProductQuery('');
    setSuggestions([]);
  };

  const header = (
    <View style={styles.header}>
      <Select
        label={t('inventory.movementsPage.branch')}
        value={branchId}
        options={[
          { value: ALL_BRANCHES, label: t('inventory.movementsPage.allBranches') },
          ...branches.map((branch) => ({ value: branch.id, label: branch.name })),
        ]}
        onChange={lockedBranch ? () => undefined : setBranchId}
      />
      <Select
        label={t('inventory.movementsPage.type')}
        value={type}
        options={[
          { value: ALL_TYPES, label: t('inventory.movementsPage.allTypes') },
          ...STOCK_MOVEMENT_TYPES.map((item) => ({
            value: item,
            label: t(`inventory.types.${item}`),
          })),
        ]}
        onChange={setType}
      />
      <View style={styles.dates}>
        <TextField
          containerStyle={styles.flex}
          label={t('inventory.movementsPage.from')}
          placeholder={t('inventory.movementsPage.dateHint')}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          value={from}
          onChangeText={setFrom}
        />
        <TextField
          containerStyle={styles.flex}
          label={t('inventory.movementsPage.to')}
          placeholder={t('inventory.movementsPage.dateHint')}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          value={to}
          onChangeText={setTo}
        />
      </View>
      {productId !== null ? (
        <View>
          <AppText weight="medium" style={styles.label}>
            {t('inventory.movementsPage.product')}
          </AppText>
          <View style={styles.picked}>
            <AppText numberOfLines={1} style={styles.flex}>
              {productName}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('inventory.movementsPage.clearProduct')}
              hitSlop={8}
              onPress={() => {
                setProductId(null);
                setProductName('');
              }}
            >
              <Icon name="x-mark" size={18} color={colors.text} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View>
          <TextField
            label={t('inventory.movementsPage.product')}
            placeholder={t('inventory.movementsPage.productPlaceholder')}
            autoCorrect={false}
            value={productQuery}
            onChangeText={setProductQuery}
          />
          {suggestions.length ? (
            <Card flush style={styles.suggestions}>
              {suggestions.map((item, index) => (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  onPress={() => pickProduct(item)}
                  style={[styles.suggestion, index > 0 && styles.divider]}
                >
                  <AppText numberOfLines={1}>{item.name}</AppText>
                </Pressable>
              ))}
            </Card>
          ) : null}
        </View>
      )}
      <ErrorNote message={list.error} />
    </View>
  );

  const empty = loading ? (
    <Skeleton style={styles.skeleton} />
  ) : list.error ? null : (
    <Card style={styles.empty}>
      <AppText variant="h3">{t('inventory.movementsPage.empty')}</AppText>
      <AppText style={styles.muted}>{t('inventory.movementsPage.emptyText')}</AppText>
    </Card>
  );

  const renderItem = ({ item }: { item: MovementView }) => (
    <Card flush>
      <ProductMovementRow
        movement={item}
        timezone={timezones.get(item.branchId) ?? 'America/Mexico_City'}
        branchName={branchName(item.branchId)}
        onOpenProduct={() => navigation.navigate('Product', { id: item.product.id })}
      />
    </Card>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader
          title={t('inventory.movementsPage.title')}
          subtitle={t('inventory.movementsPage.lead')}
        />
        <FlatList
          data={loading ? [] : list.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={empty ?? undefined}
          renderItem={renderItem}
          ItemSeparatorComponent={Separator}
          ListFooterComponent={
            list.loadingMore ? (
              <ActivityIndicator style={styles.more} color={colors.brandText} />
            ) : undefined
          }
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.5}
          refreshing={list.refreshing}
          onRefresh={list.refresh}
        />
      </SafeAreaView>
    </Screen>
  );
}

const Separator = () => <View style={styles.separator} />;

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    flex: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40 },
    header: { gap: 14, marginBottom: 16 },
    dates: { flexDirection: 'row', gap: 12 },
    label: { marginBottom: 8, fontSize: 14, color: colors.text },
    picked: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 48,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
      paddingHorizontal: 14,
    },
    suggestions: { marginTop: 8 },
    suggestion: { padding: 14 },
    divider: { borderTopWidth: 1, borderTopColor: colors.border },
    separator: { height: 8 },
    skeleton: { height: 256, borderRadius: radius.lg },
    empty: { gap: 8 },
    muted: { color: colors.muted },
    more: { marginVertical: 20 },
  })
);
