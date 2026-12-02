import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t, tCount } from '../../core/i18n/i18n';
import { Branch, StaffOption } from '../../core/models/models';
import { SaleListQuery, SaleSummary } from '../../core/models/money';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { moneyApi } from '../../core/services/money-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useLiveRefresh } from '../../core/services/live-refresh';
import { usePaged } from '../../core/services/use-paged';
import { pesos } from '../../core/utils/mexico';
import { can, formatDateTime } from '../../core/utils/money';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { MoneyChips } from '../../shared/components/money-chips/money-chips';
import { MoneyDayField } from '../../shared/components/money-day-field/money-day-field';
import { InboxBell } from '../../shared/components/inbox-bell/inbox-bell';
import { Screen } from '../../shared/components/screen/screen';
import { SaleStatusBadge } from '../../shared/components/sale-status/sale-status';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';

type StatusFilter = 'all' | 'quote' | 'balance' | 'paid' | 'cancelled';
const STATUS_FILTERS: StatusFilter[] = ['all', 'quote', 'balance', 'paid', 'cancelled'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ALL = 0;

/** Ventas de la óptica con filtros por estado, fechas, vendedor, sucursal y folio. */
export function SalesPage() {
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const canSell = can(user?.role, 'sell');

  const [status, setStatus] = useState<StatusFilter>('all');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sellerId, setSellerId] = useState(ALL);
  const [branchId, setBranchId] = useState(ALL);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);

  useEffect(() => {
    Promise.all([api.branches(), api.staffOptions()])
      .then(([loadedBranches, loadedStaff]) => {
        setBranches(loadedBranches.filter((branch) => branch.active));
        setStaff(
          loadedStaff.filter((member) => ['owner', 'seller', 'cashier'].includes(member.role))
        );
      })
      .catch(() => setBranches([]));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const query = useMemo<SaleListQuery>(
    () => ({
      ...(status === 'balance' ? { withBalance: true } : {}),
      ...(status === 'quote' || status === 'paid' || status === 'cancelled' ? { status } : {}),
      q: search,
      from: DAY.test(from) ? from : '',
      to: DAY.test(to) ? to : '',
      sellerId: sellerId || undefined,
      branchId: branchId || undefined,
    }),
    [status, search, from, to, sellerId, branchId]
  );

  const fetchPage = useCallback(
    (page: number) => moneyApi.sales({ ...query, page, limit: 20 }),
    [query]
  );
  const list = usePaged(fetchPage);
  useLiveRefresh(['sale.updated'], list.refreshAll);

  const showBranchFilter = user?.branchId == null && branches.length > 1;
  const filtered =
    status !== 'all' || !!search || !!query.from || !!query.to || !!sellerId || !!branchId;

  const clearFilters = () => {
    setStatus('all');
    setSearchText('');
    setSearch('');
    setFrom('');
    setTo('');
    setSellerId(ALL);
    setBranchId(ALL);
  };

  const when = (sale: SaleSummary) => {
    const zone = branches.find((branch) => branch.id === sale.branchId)?.timezone;
    return formatDateTime(sale.createdAt, zone ?? 'America/Mexico_City');
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <View style={styles.titles}>
          <AppText variant="h1" accessibilityRole="header">
            {t('sales.list.title')}
          </AppText>
          <AppText style={styles.muted}>{t('sales.list.lead')}</AppText>
        </View>
        <InboxBell />
      </View>
      {canSell ? (
        <Button
          icon="plus"
          label={t('sales.list.newSale')}
          onPress={() => navigation.navigate('NewSale')}
        />
      ) : null}
      <MoneyChips
        scroll
        accessibilityLabel={t('sales.list.statusLabel')}
        options={STATUS_FILTERS.map((option) => ({
          value: option,
          label:
            option === 'all'
              ? t('sales.list.all')
              : option === 'balance'
              ? t('sales.list.withBalance')
              : t(`sales.status.${option}`),
        }))}
        value={status}
        onChange={setStatus}
      />
      <TextField
        icon="magnifying-glass"
        accessibilityLabel={t('sales.list.searchLabel')}
        placeholder={t('sales.list.search')}
        maxLength={80}
        returnKeyType="search"
        autoCorrect={false}
        value={searchText}
        onChangeText={setSearchText}
      />
      <View style={styles.dates}>
        <MoneyDayField
          label={t('sales.list.from')}
          value={from}
          onChange={setFrom}
          containerStyle={styles.date}
        />
        <MoneyDayField
          label={t('sales.list.to')}
          value={to}
          onChange={setTo}
          containerStyle={styles.date}
        />
      </View>
      <View style={styles.selects}>
        <Select
          pill
          label={t('sales.list.seller')}
          value={sellerId}
          options={[
            { value: ALL, label: t('sales.list.allSellers') },
            ...staff.map((member) => ({ value: member.id, label: member.name })),
          ]}
          onChange={setSellerId}
        />
        {showBranchFilter ? (
          <Select
            pill
            label={t('sales.list.branch')}
            value={branchId}
            options={[
              { value: ALL, label: t('sales.list.allBranches') },
              ...branches.map((branch) => ({ value: branch.id, label: branch.name })),
            ]}
            onChange={setBranchId}
          />
        ) : null}
      </View>
      <ErrorNote message={list.error} />
      {!list.loading && list.items.length ? (
        <AppText variant="small" style={styles.muted}>
          {tCount('sales.list.count', list.total)}
        </AppText>
      ) : null}
    </View>
  );

  const empty = list.loading ? (
    <View style={styles.skeletons}>
      {[1, 2, 3, 4].map((n) => (
        <Skeleton key={n} style={styles.skeleton} />
      ))}
    </View>
  ) : list.error ? undefined : (
    <Card style={styles.empty}>
      <AppText variant="h3">
        {filtered ? t('sales.list.emptyFiltered') : t('sales.list.empty')}
      </AppText>
      {filtered ? (
        <Button variant="secondary" label={t('sales.list.clearFilters')} onPress={clearFilters} />
      ) : (
        <>
          <AppText style={styles.muted}>{t('sales.list.emptyHint')}</AppText>
          {canSell ? (
            <Button
              label={t('sales.list.newSale')}
              onPress={() => navigation.navigate('NewSale')}
            />
          ) : null}
        </>
      )}
    </Card>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <FlatList
          data={list.loading ? [] : list.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          ItemSeparatorComponent={Separator}
          renderItem={({ item }) => (
            <Card
              onPress={() => navigation.navigate('Sale', { id: item.id })}
              accessibilityLabel={t('sales.list.open', { folio: item.folio })}
              style={styles.row}
            >
              <View style={styles.rowTop}>
                <AppText weight="semibold" style={styles.folio}>
                  {item.folio}
                </AppText>
                <SaleStatusBadge status={item.status} />
              </View>
              <AppText weight="medium" numberOfLines={1}>
                {item.patient?.name ?? t('sales.publicSale')}
              </AppText>
              <AppText variant="small" numberOfLines={1} style={styles.muted}>
                {when(item)} · {item.seller.name}
              </AppText>
              <View style={styles.figures}>
                <View>
                  <AppText variant="small" style={styles.muted}>
                    {t('sales.list.total')}
                  </AppText>
                  <AppText weight="semibold">{pesos(item.total)}</AppText>
                </View>
                <View>
                  <AppText variant="small" style={styles.muted}>
                    {t('sales.list.paid')}
                  </AppText>
                  <AppText>{pesos(item.paid)}</AppText>
                </View>
                {item.status === 'open' ? (
                  <View>
                    <AppText variant="small" style={styles.muted}>
                      {t('sales.list.balance')}
                    </AppText>
                    <AppText weight="semibold" style={styles.balance}>
                      {pesos(item.balance)}
                    </AppText>
                  </View>
                ) : null}
              </View>
            </Card>
          )}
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
    scroll: { paddingHorizontal: gutter, paddingBottom: 40 },
    header: { gap: 12, paddingTop: 16, marginBottom: 16 },
    titleRow: { flexDirection: 'row', alignItems: 'center' },
    titles: { flex: 1, gap: 2 },
    muted: { color: colors.muted },
    dates: { flexDirection: 'row', gap: 12 },
    date: { flex: 1 },
    selects: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    separator: { height: 12 },
    skeletons: { gap: 12 },
    skeleton: { height: 132, borderRadius: radius.lg },
    empty: { gap: 12 },
    row: { gap: 4 },
    rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    folio: { fontVariant: ['tabular-nums'] },
    figures: { flexDirection: 'row', gap: 24, marginTop: 8 },
    balance: { color: colors.warningText },
    more: { marginVertical: 20 },
  })
);
