import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t, tCount } from '../../core/i18n/i18n';
import { Branch } from '../../core/models/models';
import {
  LAB_BOARD_STATUSES,
  LabBoard,
  LabOrderStatus,
  LabOrderSummary,
} from '../../core/models/money';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { useLiveRefresh } from '../../core/services/live-refresh';
import { moneyApi } from '../../core/services/money-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { can, formatLocalDate, nextLabStatus } from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { MoneyChip, MoneyChips } from '../../shared/components/money-chips/money-chips';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';

type Columns = Record<LabOrderStatus, LabOrderSummary[]>;

const emptyColumns = (): Columns => ({
  ordered: [],
  in_lab: [],
  beveling: [],
  ready: [],
  delivered: [],
  cancelled: [],
});

const ALL = 0;

/** Tablero del laboratorio: una pestaña por estado, con las atrasadas resaltadas. */
export function LabPage() {
  const { user } = useAuth();
  const toasts = useToasts();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const canManage = can(user?.role, 'manageLab');

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState(ALL);
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [onlyLate, setOnlyLate] = useState(false);
  const [tab, setTab] = useState<LabOrderStatus>('ordered');
  const [board, setBoard] = useState<LabBoard | null>(null);
  const [columns, setColumns] = useState<Columns>(emptyColumns());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const showBranch = user?.branchId == null && branches.length > 1;
  const filtered = !!search || onlyLate;
  const total = LAB_BOARD_STATUSES.reduce((sum, status) => sum + (board?.counts[status] ?? 0), 0);

  useEffect(() => {
    api
      .branches()
      .then((loaded) => setBranches(loaded.filter((branch) => branch.active)))
      .catch(() => setBranches([]));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const load = useCallback(async () => {
    setError('');
    const branch = branchId || undefined;
    try {
      const [loadedBoard, ...pages] = await Promise.all([
        moneyApi.labBoard(branch),
        ...LAB_BOARD_STATUSES.map((status) =>
          moneyApi.labOrders({
            status,
            branchId: branch,
            q: search,
            late: onlyLate || undefined,
            limit: status === 'delivered' ? 20 : 100,
          })
        ),
      ]);
      const next = emptyColumns();
      LAB_BOARD_STATUSES.forEach((status, index) => (next[status] = pages[index].items));
      setBoard(loadedBoard);
      setColumns(next);
    } catch (reason) {
      setError(moneyErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [branchId, search, onlyLate]);

  useEffect(() => {
    load();
  }, [load]);

  useLiveRefresh(['lab.updated'], load);

  const advance = async (order: LabOrderSummary) => {
    const next = nextLabStatus(order.status);
    if (!next || busyId !== null) return;
    setBusyId(order.id);
    setError('');
    try {
      await moneyApi.changeLabStatus(order.id, next);
      toasts.success(
        t('lab.board.advanced', { folio: order.folio, status: t(`lab.status.${next}`) })
      );
      await load();
    } catch (reason) {
      setError(moneyErrorMessage(reason));
    } finally {
      setBusyId(null);
    }
  };

  const orders = columns[tab];

  const header = (
    <View style={styles.header}>
      <View style={styles.titles}>
        <AppText variant="h1" accessibilityRole="header">
          {t('lab.board.title')}
        </AppText>
        <AppText style={styles.muted}>{t('lab.board.lead')}</AppText>
        {board && board.late > 0 ? (
          <View style={styles.late}>
            <Badge tone="danger" label={tCount('lab.board.lateCount', board.late)} />
          </View>
        ) : null}
      </View>
      <TextField
        icon="magnifying-glass"
        accessibilityLabel={t('lab.board.searchLabel')}
        placeholder={t('lab.board.search')}
        maxLength={80}
        returnKeyType="search"
        autoCorrect={false}
        value={searchText}
        onChangeText={setSearchText}
      />
      <View style={styles.filters}>
        {showBranch ? (
          <Select
            pill
            label={t('lab.board.branch')}
            value={branchId}
            options={[
              { value: ALL, label: t('sales.list.allBranches') },
              ...branches.map((branch) => ({ value: branch.id, label: branch.name })),
            ]}
            onChange={setBranchId}
          />
        ) : null}
        <MoneyChip
          label={t('lab.board.onlyLate')}
          selected={onlyLate}
          onPress={() => setOnlyLate(!onlyLate)}
        />
      </View>
      <ErrorNote message={error} />
      {!loading && (total > 0 || filtered) ? (
        <MoneyChips
          scroll
          accessibilityLabel={t('lab.board.tabs')}
          options={LAB_BOARD_STATUSES.map((status) => ({
            value: status,
            label: `${t(`lab.status.${status}`)} ${board?.counts[status] ?? 0}`,
          }))}
          value={tab}
          onChange={setTab}
        />
      ) : null}
    </View>
  );

  const empty = loading ? (
    <View style={styles.skeletons}>
      {[1, 2, 3].map((n) => (
        <Skeleton key={n} style={styles.skeleton} />
      ))}
    </View>
  ) : error ? undefined : !total && !filtered ? (
    <Card style={styles.empty}>
      <AppText variant="h3">{t('lab.board.emptyAll')}</AppText>
      <AppText style={styles.muted}>{t('lab.board.emptyAllHint')}</AppText>
    </Card>
  ) : (
    <Card style={styles.empty}>
      <AppText style={styles.muted}>
        {filtered ? t('lab.board.emptyFiltered') : t('lab.board.emptyColumn')}
      </AppText>
    </Card>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <FlatList
          data={loading ? [] : orders}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          ItemSeparatorComponent={Separator}
          ListFooterComponent={
            tab === 'delivered' && (board?.counts.delivered ?? 0) > 20 ? (
              <AppText variant="small" style={[styles.muted, styles.more]}>
                {t('lab.board.moreDelivered')}
              </AppText>
            ) : undefined
          }
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load().finally(() => setRefreshing(false));
          }}
          renderItem={({ item }) => {
            const next = canManage ? nextLabStatus(item.status) : null;
            return (
              <Card
                onPress={() => navigation.navigate('LabOrder', { id: item.id })}
                accessibilityLabel={t('lab.board.open', { folio: item.folio })}
                style={[styles.row, item.late && styles.lateRow]}
              >
                <View style={styles.rowTop}>
                  <AppText weight="semibold" style={styles.figure}>
                    {item.folio}
                  </AppText>
                  {item.late ? <Badge tone="danger" label={t('lab.board.late')} /> : null}
                </View>
                <AppText weight="medium" numberOfLines={1}>
                  {item.patient?.name ?? t('lab.detail.noPatient')}
                </AppText>
                <AppText variant="small" style={styles.muted}>
                  {item.promisedOn
                    ? t('lab.board.promised', { date: formatLocalDate(item.promisedOn) })
                    : t('lab.board.noDate')}
                </AppText>
                <AppText variant="small" numberOfLines={1} style={styles.muted}>
                  {item.labName ?? t('lab.board.noLab')}
                </AppText>
                {next ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    label={t(`lab.advance.${next}`)}
                    disabled={busyId !== null}
                    onPress={() => advance(item)}
                    style={styles.advance}
                  />
                ) : null}
              </Card>
            );
          }}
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
    titles: { gap: 2 },
    late: { alignItems: 'flex-start', marginTop: 6 },
    muted: { color: colors.muted },
    filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    separator: { height: 12 },
    skeletons: { gap: 12 },
    skeleton: { height: 120, borderRadius: radius.lg },
    empty: { gap: 8 },
    row: { gap: 2 },
    lateRow: { borderColor: colors.danger },
    rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    figure: { fontVariant: ['tabular-nums'] },
    advance: { marginTop: 10 },
    more: { marginTop: 12 },
  })
);
