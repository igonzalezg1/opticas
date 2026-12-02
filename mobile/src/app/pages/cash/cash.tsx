import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../../core/i18n/i18n';
import { Branch } from '../../core/models/models';
import { CashSessionDetail } from '../../core/models/money';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { useLiveRefresh } from '../../core/services/live-refresh';
import { moneyApi } from '../../core/services/money-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { usePaged } from '../../core/services/use-paged';
import { pesos } from '../../core/utils/mexico';
import { can, cashDifference, formatDateTime } from '../../core/utils/money';
import { moneyErrorMessage } from '../../core/utils/money-errors';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Modal } from '../../shared/components/modal/modal';
import { MoneyAmountField } from '../../shared/components/money-amount-field/money-amount-field';
import { MoneyCashSummary } from '../../shared/components/money-cash-summary/money-cash-summary';
import { differenceText } from '../../shared/components/money-cash-summary/cash-text';
import { MoneyRow } from '../../shared/components/money-row/money-row';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';

type CashModalName = 'in' | 'out' | 'close';

/** La caja de la sucursal: apertura, entradas y salidas, corte y cortes anteriores. */
export function CashPage() {
  const { user } = useAuth();
  const toasts = useToasts();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const canUse = can(user?.role, 'cash');

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<CashSessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [modal, setModal] = useState<CashModalName | null>(null);
  const [openingAmount, setOpeningAmount] = useState<number | null>(0);
  const [movementAmount, setMovementAmount] = useState<number | null>(null);
  const [movementReason, setMovementReason] = useState('');
  const [countedAmount, setCountedAmount] = useState<number | null>(null);
  const [closeNotes, setCloseNotes] = useState('');

  const showBranch = user?.branchId == null && branches.length > 1;
  const zoneOf = (id: number | null) =>
    branches.find((branch) => branch.id === id)?.timezone ?? 'America/Mexico_City';
  const zone = zoneOf(branchId);
  const difference = session ? cashDifference(countedAmount, session.totals.expectedCash) : null;

  useEffect(() => {
    api
      .branches()
      .then((loaded) => {
        const active = loaded.filter((branch) => branch.active);
        setBranches(active);
        setBranchId(user?.branchId ?? active[0]?.id ?? null);
      })
      .catch((reason: unknown) => {
        setError(moneyErrorMessage(reason));
        setLoading(false);
      })
      .finally(() => setReady(true));
  }, [user?.branchId]);

  const load = useCallback(async () => {
    setError('');
    try {
      setSession(await moneyApi.currentCash(branchId ?? undefined));
    } catch (reason) {
      setError(moneyErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  useLiveRefresh(['sale.updated'], () => (ready ? load() : undefined));

  const fetchHistory = useCallback(
    (page: number) =>
      ready
        ? moneyApi.cashSessions({ branchId: branchId ?? undefined, page, limit: 10 })
        : Promise.resolve({ items: [], total: 0, page: 1, limit: 10 }),
    [ready, branchId]
  );
  const history = usePaged(fetchHistory);

  const openModal = (name: CashModalName) => {
    setActionError('');
    setMovementAmount(null);
    setMovementReason('');
    setCountedAmount(null);
    setCloseNotes('');
    setModal(name);
  };

  const run = async (action: () => Promise<void>) => {
    if (saving) return;
    setSaving(true);
    setActionError('');
    try {
      await action();
    } catch (reason) {
      setActionError(moneyErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  const openCash = () =>
    run(async () => {
      setSession(
        await moneyApi.openCash({
          branchId: branchId ?? undefined,
          openingAmount: Math.max(0, openingAmount ?? 0),
        })
      );
      toasts.success(t('cash.closed.toast'));
      history.refresh();
    });

  const addMovement = () => {
    if ((modal !== 'in' && modal !== 'out') || !movementAmount || movementAmount <= 0) return;
    const type = modal;
    return run(async () => {
      setSession(
        await moneyApi.addCashMovement({
          branchId: branchId ?? undefined,
          type,
          amount: movementAmount,
          reason: movementReason.trim(),
        })
      );
      toasts.success(t('cash.movement.toast'));
      setModal(null);
    });
  };

  const closeCash = () => {
    if (countedAmount === null || countedAmount < 0) return;
    return run(async () => {
      const closed = await moneyApi.closeCash({
        branchId: branchId ?? undefined,
        countedAmount,
        ...(closeNotes.trim() ? { notes: closeNotes.trim() } : {}),
      });
      toasts.success(t('cash.close.toast'));
      setModal(null);
      setSession(null);
      history.refresh();
      navigation.navigate('CashSession', { id: closed.id });
    });
  };

  const header = (
    <View style={styles.header}>
      <AppText style={styles.muted}>{t('cash.lead')}</AppText>
      {showBranch ? (
        <Select
          label={t('cash.branch')}
          value={branchId}
          options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
          onChange={setBranchId}
        />
      ) : null}
      <ErrorNote message={error} />
      {loading ? (
        <Skeleton style={styles.skeleton} />
      ) : !canUse ? (
        <View style={styles.info}>
          <AppText>{t('sales.errors.SALE_LOCKED')}</AppText>
        </View>
      ) : session ? (
        <View style={styles.stack}>
          <AppText style={styles.muted}>
            {t('cash.open.since', {
              date: formatDateTime(session.openedAt, zone),
              name: session.openedBy.name ?? '',
            })}
          </AppText>
          <View style={styles.actions}>
            <Button
              size="sm"
              variant="secondary"
              icon="arrow-down-tray"
              label={t('cash.open.movement.in')}
              onPress={() => openModal('in')}
            />
            <Button
              size="sm"
              variant="secondary"
              icon="arrow-up-tray"
              label={t('cash.open.movement.out')}
              onPress={() => openModal('out')}
            />
            <Button
              size="sm"
              variant="secondary"
              icon="arrow-path"
              label={t('cash.refresh')}
              onPress={() => load()}
            />
          </View>
          <Button label={t('cash.open.close')} onPress={() => openModal('close')} />
          <MoneyCashSummary
            session={session}
            zone={zone}
            onOpenSale={(id) => navigation.navigate('Sale', { id })}
          />
        </View>
      ) : (
        <Card style={styles.stack}>
          <AppText variant="h2">{t('cash.closed.title')}</AppText>
          <AppText style={styles.muted}>{t('cash.closed.text')}</AppText>
          <MoneyAmountField
            label={t('cash.closed.opening')}
            hint={t('cash.closed.openingHint')}
            value={openingAmount}
            onChange={setOpeningAmount}
          />
          <ErrorNote message={actionError} />
          <Button label={t('cash.closed.open')} disabled={saving} onPress={() => openCash()} />
        </Card>
      )}
      <AppText variant="h2" accessibilityRole="header" style={styles.historyTitle}>
        {t('cash.history.title')}
      </AppText>
      <ErrorNote message={history.error} />
    </View>
  );

  const empty = history.loading ? (
    <Skeleton style={styles.rowSkeleton} />
  ) : history.error ? undefined : (
    <Card style={styles.stack}>
      <AppText weight="semibold">{t('cash.history.empty')}</AppText>
      <AppText style={styles.muted}>{t('cash.history.emptyHint')}</AppText>
    </Card>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('cash.title')} />
        <FlatList
          data={history.loading ? [] : history.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          ItemSeparatorComponent={Separator}
          onEndReached={history.loadMore}
          onEndReachedThreshold={0.5}
          refreshing={history.refreshing}
          onRefresh={() => {
            history.refresh();
            load();
          }}
          ListFooterComponent={
            history.loadingMore ? (
              <ActivityIndicator style={styles.more} color={colors.brandText} />
            ) : undefined
          }
          renderItem={({ item }) => {
            const date = formatDateTime(item.openedAt, zoneOf(item.branchId));
            return (
              <Card
                onPress={() => navigation.navigate('CashSession', { id: item.id })}
                accessibilityLabel={t('cash.history.open', { date })}
                style={styles.row}
              >
                <AppText weight="semibold">{date}</AppText>
                <AppText variant="small" style={styles.muted}>
                  {t('cash.history.by', { name: item.openedBy.name ?? '' })}
                  {!item.closedAt ? ` · ${t('cash.history.stillOpen')}` : ''}
                </AppText>
                {item.expectedAmount !== null ? (
                  <MoneyRow
                    muted
                    label={t('cash.history.expected')}
                    value={pesos(item.expectedAmount)}
                  />
                ) : null}
                {item.countedAmount !== null ? (
                  <MoneyRow
                    muted
                    label={t('cash.history.counted')}
                    value={pesos(item.countedAmount)}
                  />
                ) : null}
                {item.difference !== null ? (
                  <MoneyRow
                    strong
                    label={t('cash.history.difference')}
                    value={pesos(item.difference)}
                    tone={
                      item.difference < 0 ? 'danger' : item.difference > 0 ? 'warning' : 'success'
                    }
                  />
                ) : null}
              </Card>
            );
          }}
        />

        <Modal
          open={modal === 'in' || modal === 'out'}
          title={modal === 'in' ? t('cash.movement.titleIn') : t('cash.movement.titleOut')}
          onClose={() => setModal(null)}
        >
          <View style={styles.stack}>
            <MoneyAmountField
              label={t('cash.movement.amount')}
              hint={
                modal === 'out' && session
                  ? t('cash.movement.available', { amount: pesos(session.totals.expectedCash) })
                  : undefined
              }
              value={movementAmount}
              onChange={setMovementAmount}
            />
            <TextField
              label={t('cash.movement.reason')}
              placeholder={
                modal === 'in'
                  ? t('cash.movement.reasonPlaceholderIn')
                  : t('cash.movement.reasonPlaceholderOut')
              }
              maxLength={200}
              value={movementReason}
              onChangeText={setMovementReason}
            />
            <ErrorNote message={actionError} />
            <View style={styles.footer}>
              <Button variant="ghost" label={t('common.cancel')} onPress={() => setModal(null)} />
              <Button
                variant="dark"
                label={t('cash.movement.submit')}
                disabled={saving || !movementAmount || movementReason.trim().length < 3}
                onPress={() => addMovement()}
              />
            </View>
          </View>
        </Modal>

        <Modal
          open={modal === 'close'}
          title={t('cash.close.title')}
          onClose={() => setModal(null)}
        >
          <View style={styles.stack}>
            <AppText style={styles.muted}>{t('cash.close.lead')}</AppText>
            {session ? (
              <View style={styles.expected}>
                <MoneyRow
                  large
                  label={t('cash.close.expected')}
                  value={pesos(session.totals.expectedCash)}
                />
              </View>
            ) : null}
            <MoneyAmountField
              label={t('cash.close.counted')}
              value={countedAmount}
              onChange={setCountedAmount}
            />
            {difference === null ? (
              <AppText variant="small" style={styles.muted}>
                {t('cash.close.needCount')}
              </AppText>
            ) : (
              <AppText
                weight="semibold"
                style={
                  difference < 0 ? styles.danger : difference > 0 ? styles.warning : styles.success
                }
              >
                {differenceText(difference)}
              </AppText>
            )}
            <TextField
              label={t('cash.close.notes')}
              placeholder={t('cash.close.notesPlaceholder')}
              multiline
              maxLength={300}
              value={closeNotes}
              onChangeText={setCloseNotes}
            />
            <ErrorNote message={actionError} />
            <View style={styles.footer}>
              <Button variant="ghost" label={t('common.cancel')} onPress={() => setModal(null)} />
              <Button
                label={t('cash.close.submit')}
                disabled={saving || countedAmount === null}
                onPress={() => closeCash()}
              />
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Screen>
  );
}

const Separator = () => <View style={styles.separator} />;

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40 },
    header: { gap: 14, marginBottom: 12 },
    stack: { gap: 14 },
    muted: { color: colors.muted },
    skeleton: { height: 160, borderRadius: radius.lg },
    rowSkeleton: { height: 96, borderRadius: radius.lg },
    info: { borderRadius: radius.md, backgroundColor: colors.infoSoft, padding: 14 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    historyTitle: { marginTop: 12 },
    separator: { height: 12 },
    row: { gap: 6 },
    more: { marginVertical: 20 },
    expected: { borderRadius: radius.md, backgroundColor: colors.surface, padding: 14 },
    footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
    danger: { color: colors.dangerText },
    warning: { color: colors.warningText },
    success: { color: colors.successText },
  })
);
