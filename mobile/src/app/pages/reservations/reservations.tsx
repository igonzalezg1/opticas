import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tCount } from '../../core/i18n/i18n';
import { useT } from '../../core/i18n/use-t';
import { Branch } from '../../core/models/models';
import { ReservationStatus, ReservationSummary, StaffReservation } from '../../core/models/portal';
import { api } from '../../core/services/api';
import { mediaUrl } from '../../core/services/api-client';
import { useAuth } from '../../core/services/auth';
import { RootStackParamList } from '../../core/services/navigation';
import { portalApi } from '../../core/services/portal-api';
import { useToasts } from '../../core/services/toast';
import { usePaged } from '../../core/services/use-paged';
import { sessionWhen } from '../../core/utils/dates';
import { apiErrorCode, apiErrorMessage } from '../../core/utils/format';
import { formatPhone, pesos } from '../../core/utils/mexico';
import { INBOX_POLL_MS, previewMessage, sortByAttention } from '../../core/utils/reservation-chat';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Screen } from '../../shared/components/screen/screen';
import { Segmented } from '../../shared/components/segmented/segmented';
import { useScreenActive } from '../../shared/components/reservation-chat/use-screen-active';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';
import { isUrgent, reservationLeft } from './reservation-left';
import { ReservationStatusBadge } from './reservation-status-badge';

type Tab = 'pending' | 'confirmed' | 'all';

const CLOSED: ReservationStatus[] = ['expired', 'cancelled', 'rejected', 'fulfilled'];
const PAGE_SIZE = 20;
const ALL_BRANCHES = 0;
const TICK_MS = 30_000;
const DEFAULT_TIMEZONE = 'America/Mexico_City';

/** Bandeja de apartados del portal: resumen, filtro por estado, tiempo restante y confirmar rápido. */
export function ReservationsPage() {
  const t = useT();
  const toasts = useToasts();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const canWrite = ['owner', 'seller'].includes(user?.role ?? '');
  const lockedBranch = user?.branchId != null;

  const [status, setStatus] = useState<ReservationStatus | ''>('pending');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [branchId, setBranchId] = useState(user?.branchId ?? ALL_BRANCHES);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [summary, setSummary] = useState<ReservationSummary | null>(null);
  const [newLeads, setNewLeads] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [overrides, setOverrides] = useState<Record<number, StaffReservation>>({});
  const [pulling, setPulling] = useState(false);
  const active = useScreenActive();

  const refreshSummary = useCallback(() => {
    portalApi
      .reservationSummary()
      .then(setSummary)
      .catch(() => setSummary(null));
  }, []);

  useEffect(() => {
    api
      .branches()
      .then(setBranches)
      .catch(() => undefined);
    refreshSummary();
    portalApi
      .leads({ status: 'new', limit: 1 })
      .then((page) => setNewLeads(page.total))
      .catch(() => undefined);
  }, [refreshSummary]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(tick);
  }, []);

  const timezones = useMemo(
    () => new Map(branches.map((branch) => [branch.id, branch.timezone])),
    [branches]
  );

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const fetchPage = useCallback(
    (page: number) =>
      portalApi.reservations({
        status: status || undefined,
        q: search || undefined,
        branchId: branchId || undefined,
        limit: PAGE_SIZE,
        page,
      }),
    [status, search, branchId]
  );
  const list = usePaged(fetchPage);

  useEffect(() => setOverrides({}), [fetchPage]);

  const items = useMemo(
    () => sortByAttention(list.items.map((item) => overrides[item.id] ?? item)),
    [list.items, overrides]
  );

  const { refresh, loading, loadingMore, items: loaded } = list;
  const quiet = !loading && !loadingMore && loaded.length <= PAGE_SIZE;
  const refreshVisible = useRef<() => void>(() => undefined);
  refreshVisible.current = () => {
    refreshSummary();
    if (quiet) refresh();
  };

  useEffect(() => {
    if (!active) return;
    refreshVisible.current();
    const timer = setInterval(() => refreshVisible.current(), INBOX_POLL_MS);
    return () => clearInterval(timer);
  }, [active]);

  const counts = summary?.counts;
  const tab: Tab | null =
    status === 'pending' || status === 'confirmed' ? status : status === '' ? 'all' : null;
  const closedStatus = CLOSED.includes(status as ReservationStatus) ? status : '';

  const confirm = async (item: StaffReservation) => {
    if (confirmingId !== null) return;
    setConfirmingId(item.id);
    try {
      const updated = await portalApi.confirmReservation(item.id);
      setOverrides((current) => ({ ...current, [item.id]: updated }));
      toasts.success(t('reservations.confirmed'));
      refreshSummary();
      if (status === 'pending') list.refresh();
    } catch (reason) {
      toasts.error(
        apiErrorCode(reason) === 'RESERVATION_CLOSED'
          ? t('reservations.closedError')
          : apiErrorMessage(reason)
      );
      list.refresh();
      refreshSummary();
    } finally {
      setConfirmingId(null);
    }
  };

  const header = (
    <View style={styles.header}>
      <Button
        size="sm"
        variant="secondary"
        icon="chat-bubble-left-right"
        label={
          newLeads > 0
            ? `${t('reservations.leadsLink')} (${newLeads})`
            : t('reservations.leadsLink')
        }
        onPress={() => navigation.navigate('Leads')}
        style={styles.leads}
      />
      {summary ? (
        <Card flush style={styles.summary}>
          <SummaryCell label={t('reservations.summary.pending')} value={summary.counts.pending} />
          <SummaryCell
            label={t('reservations.summary.confirmed')}
            value={summary.counts.confirmed}
            divided
          />
          <SummaryCell
            label={t('reservations.summary.expiringSoon')}
            value={summary.expiringSoon}
            warn={summary.expiringSoon > 0}
            ruled
          />
          <SummaryCell
            label={t('reservations.summary.unread')}
            value={summary.unreadMessages}
            warn={summary.unreadMessages > 0}
            divided
            ruled
          />
        </Card>
      ) : null}
      <Segmented<Tab>
        accessibilityLabel={t('reservations.tabs.label')}
        value={tab}
        options={[
          {
            value: 'pending',
            label: `${t('reservations.tabs.pending')}${counts ? ` (${counts.pending})` : ''}`,
          },
          {
            value: 'confirmed',
            label: `${t('reservations.tabs.confirmed')}${counts ? ` (${counts.confirmed})` : ''}`,
          },
          { value: 'all', label: t('reservations.tabs.all') },
        ]}
        onChange={(value) => setStatus(value === 'all' ? '' : value)}
      />
      <View style={styles.filters}>
        <Select
          pill
          label={t('reservations.closedStatuses')}
          placeholder={t('reservations.closedStatuses')}
          value={closedStatus}
          options={[
            { value: '', label: t('reservations.closedStatuses') },
            ...CLOSED.map((item) => ({ value: item, label: t(`reservations.status.${item}`) })),
          ]}
          onChange={(value) => setStatus(value || 'pending')}
        />
        {branches.length > 1 && !lockedBranch ? (
          <Select
            pill
            label={t('reservations.branch')}
            value={branchId}
            options={[
              { value: ALL_BRANCHES, label: t('reservations.allBranches') },
              ...branches.map((branch) => ({ value: branch.id, label: branch.name })),
            ]}
            onChange={setBranchId}
          />
        ) : null}
      </View>
      <TextField
        icon="magnifying-glass"
        accessibilityLabel={t('common.search')}
        placeholder={t('reservations.search')}
        maxLength={80}
        returnKeyType="search"
        autoCorrect={false}
        value={searchText}
        onChangeText={setSearchText}
      />
      <ErrorNote message={list.error} />
    </View>
  );

  const emptyKey =
    status === 'pending' && !search ? 'pending' : search || status !== '' ? 'other' : 'none';
  const empty = list.loading ? (
    <View style={styles.skeletons}>
      {[1, 2, 3].map((n) => (
        <Skeleton key={n} style={styles.skeleton} />
      ))}
    </View>
  ) : list.error ? null : (
    <Card style={styles.empty}>
      <AppText variant="h3">{t(`reservations.empty.${emptyKey}`)}</AppText>
      <AppText style={styles.muted}>{t(`reservations.empty.${emptyKey}Text`)}</AppText>
      {emptyKey === 'pending' && summary && summary.unreadMessages > 0 ? (
        <AppText
          weight="semibold"
          style={styles.link}
          accessibilityRole="link"
          onPress={() => setStatus('confirmed')}
        >
          {tCount('reservations.empty.unreadHint', summary.unreadMessages)}
        </AppText>
      ) : null}
      {emptyKey === 'none' ? (
        <Button
          variant="dark"
          label={t('reservations.empty.publish')}
          onPress={() => navigation.navigate('Inventory')}
        />
      ) : null}
    </Card>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.title}>
          <AppText variant="h1" accessibilityRole="header">
            {t('reservations.title')}
          </AppText>
          <AppText style={styles.muted}>{t('reservations.lead')}</AppText>
        </View>
        <FlatList
          data={list.loading ? [] : items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={empty ?? undefined}
          ItemSeparatorComponent={Separator}
          renderItem={({ item }) => (
            <ReservationCard
              item={item}
              now={now}
              timezone={timezones.get(item.branch.id) ?? DEFAULT_TIMEZONE}
              canConfirm={canWrite && item.status === 'pending'}
              confirming={confirmingId === item.id}
              onOpen={() => navigation.navigate('Reservation', { id: item.id })}
              onConfirm={() => confirm(item)}
            />
          )}
          ListFooterComponent={
            list.loadingMore ? (
              <ActivityIndicator style={styles.more} color={colors.brandText} />
            ) : undefined
          }
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.5}
          refreshing={pulling && list.refreshing}
          onRefresh={() => {
            setPulling(true);
            list.refresh().finally(() => setPulling(false));
            refreshSummary();
          }}
        />
      </SafeAreaView>
    </Screen>
  );
}

function SummaryCell({
  label,
  value,
  warn = false,
  divided = false,
  ruled = false,
}: {
  label: string;
  value: number;
  warn?: boolean;
  divided?: boolean;
  ruled?: boolean;
}) {
  return (
    <View style={[styles.cell, divided && styles.cellDivided, ruled && styles.cellRuled]}>
      <AppText variant="small" style={styles.muted} numberOfLines={2}>
        {label}
      </AppText>
      <AppText weight="extrabold" style={[styles.cellValue, warn && styles.warn]}>
        {value}
      </AppText>
    </View>
  );
}

interface CardProps {
  item: StaffReservation;
  now: number;
  timezone: string;
  canConfirm: boolean;
  confirming: boolean;
  onOpen: () => void;
  onConfirm: () => void;
}

function ReservationCard({
  item,
  now,
  timezone,
  canConfirm,
  confirming,
  onOpen,
  onConfirm,
}: CardProps) {
  const t = useT();
  const cover = mediaUrl(item.product.images[0]?.url);
  const left = reservationLeft(item.status, item.expiresAt, now);
  const { unreadMessages, lastMessage, appointment } = item;
  return (
    <Card
      onPress={onOpen}
      accessibilityLabel={[
        item.code,
        item.product.name,
        unreadMessages > 0 ? tCount('reservations.unread', unreadMessages) : '',
      ]
        .filter(Boolean)
        .join(', ')}
      style={styles.card}
    >
      <View style={styles.row}>
        <View style={styles.photo}>
          {cover ? (
            <Image
              source={{ uri: cover }}
              style={styles.image}
              accessibilityLabel={item.product.name}
            />
          ) : (
            <Icon name="photo" size={24} color={colors.subtle} />
          )}
        </View>
        <View style={styles.info}>
          <View style={styles.badges}>
            <Badge label={item.code} tone="neutral" />
            <ReservationStatusBadge status={item.status} />
          </View>
          <AppText weight="semibold" numberOfLines={1}>
            {item.product.name}
          </AppText>
          <AppText variant="small" style={styles.muted} numberOfLines={2}>
            {item.customerName} · {formatPhone(item.customerPhone)} · {item.branch.name}
          </AppText>
          {left ? (
            <AppText
              variant="small"
              style={isUrgent(item.status, item.expiresAt, now) ? styles.warn : styles.muted}
            >
              {left}
            </AppText>
          ) : null}
          {appointment ? (
            <AppText variant="small" weight="semibold" style={styles.pickup}>
              {t('reservations.pickup', { when: sessionWhen(appointment.startsAt, timezone) })}
            </AppText>
          ) : null}
        </View>
      </View>
      {lastMessage ? (
        <View style={styles.last}>
          <Icon name="chat-bubble-left-right" size={16} color={colors.muted} />
          <AppText
            variant="small"
            style={[styles.muted, styles.lastText, unreadMessages > 0 && styles.lastUnread]}
            numberOfLines={2}
          >
            {`${t(`reservations.lastFrom.${lastMessage.sender}`)}: ${previewMessage(
              lastMessage.body,
              100
            )}`}
          </AppText>
          {unreadMessages > 0 ? (
            <Badge label={tCount('reservations.unread', unreadMessages)} tone="dark" />
          ) : null}
        </View>
      ) : null}
      <View style={styles.footer}>
        <AppText weight="bold" style={styles.price}>
          {pesos(item.price)}
        </AppText>
        {canConfirm ? (
          <Button
            size="sm"
            variant="dark"
            label={t('reservations.confirm')}
            disabled={confirming}
            onPress={onConfirm}
          />
        ) : null}
      </View>
    </Card>
  );
}

const Separator = () => <View style={styles.separator} />;

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    title: { gap: 4, paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 12 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40 },
    header: { gap: 14, marginBottom: 16 },
    leads: { alignSelf: 'flex-start' },
    summary: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: { width: '50%', gap: 6, padding: 14 },
    cellDivided: { borderLeftWidth: 1, borderLeftColor: colors.border },
    cellRuled: { borderTopWidth: 1, borderTopColor: colors.border },
    cellValue: { fontSize: 28, lineHeight: 32, fontVariant: ['tabular-nums'], color: colors.text },
    link: { color: colors.accentText },
    pickup: { color: colors.brandText },
    last: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    lastText: { flex: 1 },
    lastUnread: { color: colors.text },
    filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    muted: { color: colors.muted },
    warn: { color: colors.warningText },
    separator: { height: 12 },
    skeletons: { gap: 12 },
    skeleton: { height: 124, borderRadius: radius.lg },
    empty: { gap: 12 },
    more: { marginVertical: 20 },
    card: { gap: 12 },
    row: { flexDirection: 'row', gap: 14 },
    photo: {
      width: 64,
      height: 64,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      borderRadius: radius.md,
      backgroundColor: colors.surface,
    },
    image: { width: '100%', height: '100%' },
    info: { flex: 1, gap: 2 },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 2 },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    price: { fontVariant: ['tabular-nums'] },
  })
);
