import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t, tCount } from '../../core/i18n/i18n';
import { InvoiceListQuery, InvoiceStatus } from '../../core/models/money';
import { moneyApi } from '../../core/services/money-api';
import { RootStackParamList } from '../../core/services/navigation';
import { usePaged } from '../../core/services/use-paged';
import { pesos } from '../../core/utils/mexico';
import { formatDay } from '../../core/utils/money';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { MoneyChips } from '../../shared/components/money-chips/money-chips';
import { MoneyDayField } from '../../shared/components/money-day-field/money-day-field';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';

type Filter = 'all' | InvoiceStatus;
const FILTERS: Filter[] = ['all', 'stamped', 'cancelled'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Facturas emitidas, con filtros por estado, fechas y búsqueda. */
export function InvoicesPage() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [status, setStatus] = useState<Filter>('all');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const query = useMemo<InvoiceListQuery>(
    () => ({
      status: status === 'all' ? undefined : status,
      q: search,
      from: DAY.test(from) ? from : '',
      to: DAY.test(to) ? to : '',
    }),
    [status, search, from, to]
  );
  const fetchPage = useCallback(
    (page: number) => moneyApi.invoices({ ...query, page, limit: 20 }),
    [query]
  );
  const list = usePaged(fetchPage);
  const filtered = status !== 'all' || !!search || !!query.from || !!query.to;

  const clearFilters = () => {
    setStatus('all');
    setSearchText('');
    setSearch('');
    setFrom('');
    setTo('');
  };

  const header = (
    <View style={styles.header}>
      <AppText style={styles.muted}>{t('invoices.lead')}</AppText>
      <View style={styles.warning}>
        <AppText style={styles.warningText}>{t('invoices.simulatedShort')}</AppText>
      </View>
      <MoneyChips
        scroll
        accessibilityLabel={t('invoices.list.statusLabel')}
        options={FILTERS.map((option) => ({
          value: option,
          label: option === 'all' ? t('invoices.list.all') : t(`invoices.status.${option}`),
        }))}
        value={status}
        onChange={setStatus}
      />
      <TextField
        icon="magnifying-glass"
        accessibilityLabel={t('invoices.list.searchLabel')}
        placeholder={t('invoices.list.search')}
        maxLength={80}
        returnKeyType="search"
        autoCorrect={false}
        value={searchText}
        onChangeText={setSearchText}
      />
      <View style={styles.dates}>
        <MoneyDayField
          label={t('invoices.list.from')}
          value={from}
          onChange={setFrom}
          containerStyle={styles.date}
        />
        <MoneyDayField
          label={t('invoices.list.to')}
          value={to}
          onChange={setTo}
          containerStyle={styles.date}
        />
      </View>
      <ErrorNote message={list.error} />
      {!list.loading && list.items.length ? (
        <AppText variant="small" style={styles.muted}>
          {tCount('invoices.list.count', list.total)}
        </AppText>
      ) : null}
    </View>
  );

  const empty = list.loading ? (
    <View style={styles.skeletons}>
      {[1, 2, 3].map((n) => (
        <Skeleton key={n} style={styles.skeleton} />
      ))}
    </View>
  ) : list.error ? undefined : (
    <Card style={styles.empty}>
      <AppText variant="h3">
        {filtered ? t('invoices.list.emptyFiltered') : t('invoices.list.empty')}
      </AppText>
      {filtered ? (
        <Button
          variant="secondary"
          label={t('invoices.list.clearFilters')}
          onPress={clearFilters}
        />
      ) : (
        <>
          <AppText style={styles.muted}>{t('invoices.list.emptyHint')}</AppText>
          <Button
            variant="secondary"
            label={t('invoices.list.goToSales')}
            onPress={() => navigation.navigate('Sales')}
          />
        </>
      )}
    </Card>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('invoices.title')} />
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
              onPress={() => navigation.navigate('Invoice', { id: item.id })}
              accessibilityLabel={t('invoices.list.open', { folio: item.folio })}
              style={styles.row}
            >
              <View style={styles.rowTop}>
                <AppText weight="semibold" style={styles.figure}>
                  {item.folio}
                </AppText>
                <AppText weight="semibold" style={styles.figure}>
                  {pesos(item.total)}
                </AppText>
              </View>
              <AppText weight="medium" numberOfLines={1}>
                {item.receiver.legalName}
              </AppText>
              <AppText variant="small" numberOfLines={1} style={styles.muted}>
                {item.receiver.rfc} · {formatDay(item.stampedAt, 'America/Mexico_City')}
                {item.saleFolio ? ` · ${t('invoices.list.sale', { folio: item.saleFolio })}` : ''}
              </AppText>
              <View style={styles.badges}>
                <Badge
                  tone={item.status === 'stamped' ? 'success' : 'danger'}
                  label={t(`invoices.status.${item.status}`)}
                />
                {item.simulated ? (
                  <Badge tone="warning" label={t('invoices.simulatedBadge')} />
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
    header: { gap: 12, marginBottom: 16 },
    muted: { color: colors.muted },
    warning: { borderRadius: radius.md, backgroundColor: colors.warningSoft, padding: 12 },
    warningText: { color: colors.warningText },
    dates: { flexDirection: 'row', gap: 12 },
    date: { flex: 1 },
    separator: { height: 12 },
    skeletons: { gap: 12 },
    skeleton: { height: 110, borderRadius: radius.lg },
    empty: { gap: 12 },
    row: { gap: 4 },
    rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    figure: { fontVariant: ['tabular-nums'] },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
    more: { marginVertical: 20 },
  })
);
