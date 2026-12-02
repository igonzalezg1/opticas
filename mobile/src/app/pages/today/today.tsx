import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tCount } from '../../core/i18n/i18n';
import { useT } from '../../core/i18n/use-t';
import { Dashboard } from '../../core/models/clinic';
import { useAuth } from '../../core/services/auth';
import { clinicApi } from '../../core/services/clinic-api';
import { useLiveRefresh } from '../../core/services/live-refresh';
import { RootStackParamList, SECTION_SCREENS } from '../../core/services/navigation';
import { appointmentName } from '../../core/utils/clinic';
import { clockTime, dayOverline, greeting, startsIn } from '../../core/utils/dates';
import { apiErrorMessage, firstName } from '../../core/utils/format';
import { pesos } from '../../core/utils/mexico';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ClinicBranchPicker } from '../../shared/components/clinic-branch-picker/clinic-branch-picker';
import { canOpenSection, openNewSale } from '../../shared/components/clinic-links/clinic-links';
import { ClinicStatusBadge } from '../../shared/components/clinic-status-badge/clinic-status-badge';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { InboxBell } from '../../shared/components/inbox-bell/inbox-bell';
import { Screen } from '../../shared/components/screen/screen';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { colors, gutter, radius, themed } from '../../shared/theme';
import { attentionItems, AttentionTone, nextAppointmentId } from './attention';

const TICK_MS = 30_000;

/** Inicio del día: lo que pide acción primero, luego citas y ventas de la sucursal. */
export function TodayPage() {
  const t = useT();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const role = user?.role;
  const canSell = canOpenSection(role, 'sales');
  const canCash = canOpenSection(role, 'cash');

  const [branchId, setBranchId] = useState<number | null>(null);
  const [branchesLoaded, setBranchesLoaded] = useState(false);
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const loaded = useRef(false);

  const load = useCallback(async (branch: number | undefined) => {
    setError('');
    try {
      setData(await clinicApi.dashboard(branch));
      setNow(Date.now());
      loaded.current = true;
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (branchId !== null) load(branchId);
    else if (branchesLoaded) load(undefined);
  }, [branchId, branchesLoaded, load]);

  useLiveRefresh(
    [
      'reservation.updated',
      'appointment.updated',
      'sale.updated',
      'lab.updated',
      'stock.updated',
      'lead.created',
    ],
    () => {
      if (loaded.current) return load(branchId ?? undefined);
    }
  );

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(tick);
  }, []);

  const timezone = data?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const attention = useMemo(
    () => (data ? attentionItems(data, (section) => canOpenSection(role, section)) : []),
    [data, role]
  );
  const nextId = data ? nextAppointmentId(data, now) : null;
  const hidden = data ? data.appointments.count - data.appointments.items.length : 0;
  const cashOpenedAt =
    data?.cash.open && data.cash.openedAt ? clockTime(data.cash.openedAt, timezone) : '';

  const refresh = async () => {
    setRefreshing(true);
    await load(branchId ?? undefined);
    setRefreshing(false);
  };

  const openSection = (section: string) => navigation.navigate(SECTION_SCREENS[section]);

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        >
          <View style={styles.header}>
            <AppText variant="overline" style={styles.muted}>
              {dayOverline(new Date(now), timezone)}
            </AppText>
            <View style={styles.greetingRow}>
              <AppText variant="h1" accessibilityRole="header" style={styles.flex}>
                {greeting(new Date(now), timezone)}
                {user ? `, ${firstName(user)}` : ''}
              </AppText>
              <InboxBell />
            </View>
            <ClinicBranchPicker
              value={branchId}
              onChange={setBranchId}
              onLoaded={() => setBranchesLoaded(true)}
              style={styles.branch}
            />
          </View>

          <View style={styles.quick} accessibilityLabel={t('today.quick.label')}>
            {canSell ? (
              <Button
                size="sm"
                icon="shopping-bag"
                label={t('today.quick.newSale')}
                onPress={() => openNewSale(navigation)}
              />
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              icon="user-plus"
              label={t('today.quick.newPatient')}
              onPress={() => navigation.navigate('NewPatient')}
            />
            <Button
              size="sm"
              variant="secondary"
              icon="calendar-days"
              label={t('today.quick.newAppointment')}
              onPress={() => navigation.navigate('NewAppointment')}
            />
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <ErrorNote message={error} />
              <Button
                size="sm"
                variant="secondary"
                label={t('today.retry')}
                onPress={() => load(branchId ?? undefined)}
              />
            </View>
          ) : null}

          {loading ? (
            <View style={styles.block}>
              <Skeleton style={styles.skeletonTitle} />
              <Skeleton style={styles.skeleton} />
              <Skeleton style={styles.skeleton} />
              <Skeleton style={styles.skeleton} />
            </View>
          ) : data ? (
            <>
              <View style={styles.block}>
                <AppText variant="h2" accessibilityRole="header">
                  {t('today.attention.title')}
                </AppText>
                {attention.length ? (
                  <Card flush>
                    {attention.map((item, index) => (
                      <Pressable
                        key={item.key}
                        accessibilityRole="button"
                        accessibilityLabel={`${item.count ?? ''} ${item.title}`.trim()}
                        style={({ pressed }) => [
                          styles.attention,
                          index > 0 && styles.divider,
                          { borderLeftColor: toneColor(item.tone) },
                          pressed && styles.pressed,
                        ]}
                        onPress={() => openSection(item.section)}
                      >
                        <AppText weight="bold" style={styles.count}>
                          {item.count ?? ''}
                        </AppText>
                        <View style={styles.flex}>
                          <AppText weight="semibold">{item.title}</AppText>
                          {item.hint ? (
                            <AppText variant="small" style={styles.muted}>
                              {item.hint}
                            </AppText>
                          ) : null}
                        </View>
                        <Icon name="chevron-right" size={18} color={colors.subtle} />
                      </Pressable>
                    ))}
                  </Card>
                ) : (
                  <Card style={styles.gap}>
                    <AppText variant="h3">{t('today.attention.allClear')}</AppText>
                    <AppText style={styles.muted}>{t('today.attention.allClearBody')}</AppText>
                  </Card>
                )}
                {cashOpenedAt ? (
                  <AppText variant="small" style={styles.muted}>
                    {t('today.cash.open', { time: cashOpenedAt })}
                    {canCash ? (
                      <AppText
                        variant="small"
                        weight="semibold"
                        accessibilityRole="link"
                        style={styles.link}
                        onPress={() => openSection('cash')}
                      >
                        {` · ${t('today.cash.manage')}`}
                      </AppText>
                    ) : null}
                  </AppText>
                ) : null}
              </View>

              <View style={styles.block}>
                <View style={styles.titleRow}>
                  <AppText variant="h2" accessibilityRole="header">
                    {t('today.appointments.title')}
                  </AppText>
                  <AppText
                    variant="small"
                    weight="semibold"
                    accessibilityRole="link"
                    style={styles.link}
                    onPress={() => navigation.navigate('Agenda', { date: data.date })}
                  >
                    {t('today.appointments.seeAgenda')}
                  </AppText>
                </View>
                {data.appointments.items.length ? (
                  <Card flush>
                    {data.appointments.items.map((item, index) => {
                      const isNext = item.id === nextId;
                      const finished = item.status === 'done' || item.status === 'no_show';
                      return (
                        <Pressable
                          key={item.id}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            styles.appointment,
                            index > 0 && styles.divider,
                            isNext && styles.next,
                            finished && styles.finished,
                            pressed && styles.pressed,
                          ]}
                          onPress={() => navigation.navigate('Agenda', { date: data.date })}
                        >
                          <AppText weight="bold" style={styles.time}>
                            {clockTime(item.startsAt, data.timezone)}
                          </AppText>
                          <View style={styles.flex}>
                            <AppText weight="semibold" numberOfLines={1}>
                              {appointmentName({ customerName: item.patientName })}
                            </AppText>
                            <AppText variant="small" style={styles.muted} numberOfLines={1}>
                              {t(`agenda.types.${item.type}`)}
                              {isNext
                                ? ` · ${t('today.appointments.next')} · ${startsIn(
                                    item.startsAt,
                                    now
                                  )}`
                                : ''}
                            </AppText>
                          </View>
                          <ClinicStatusBadge status={item.status} />
                        </Pressable>
                      );
                    })}
                  </Card>
                ) : (
                  <Card style={styles.gap}>
                    <AppText style={styles.muted}>{t('today.appointments.empty')}</AppText>
                    <Button
                      size="sm"
                      variant="secondary"
                      label={t('today.appointments.emptyAction')}
                      onPress={() => navigation.navigate('NewAppointment')}
                    />
                  </Card>
                )}
                {hidden > 0 ? (
                  <AppText variant="small" style={styles.muted}>
                    {tCount('today.appointments.more', hidden)}
                  </AppText>
                ) : null}
              </View>

              <View style={styles.block}>
                <AppText variant="h2" accessibilityRole="header">
                  {t('today.sales.title')}
                </AppText>
                <Card style={styles.gap}>
                  {data.sales.count ? (
                    <>
                      <View style={styles.salesLine}>
                        <AppText weight="bold" style={styles.salesCount}>
                          {data.sales.count}
                        </AppText>
                        <AppText style={styles.muted}>
                          {tCount('today.sales.count', data.sales.count)}
                        </AppText>
                      </View>
                      {data.sales.collected !== null ? (
                        <AppText style={styles.muted}>
                          {t('today.sales.collected')}{' '}
                          <AppText weight="semibold" style={styles.amount}>
                            {pesos(data.sales.collected)}
                          </AppText>
                        </AppText>
                      ) : null}
                    </>
                  ) : (
                    <AppText style={styles.muted}>{t('today.sales.none')}</AppText>
                  )}
                  {canSell ? (
                    <AppText
                      weight="semibold"
                      accessibilityRole="link"
                      style={styles.link}
                      onPress={() => openSection('sales')}
                    >
                      {t('today.sales.action')}
                    </AppText>
                  ) : null}
                </Card>
              </View>
            </>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}

const toneColor = (tone: AttentionTone) =>
  tone === 'danger' ? colors.danger : tone === 'warning' ? colors.warning : colors.borderStrong;

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 40, gap: 24 },
    header: { gap: 4 },
    greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    flex: { flex: 1 },
    branch: { alignSelf: 'flex-start', marginTop: 8 },
    quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    errorBox: { gap: 8 },
    block: { gap: 12 },
    skeletonTitle: { height: 24, width: 180 },
    skeleton: { height: 76, borderRadius: radius.lg },
    gap: { gap: 12 },
    muted: { color: colors.muted },
    link: { color: colors.brandText },
    pressed: { opacity: 0.6 },
    divider: { borderTopWidth: 1, borderTopColor: colors.border },
    titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
    attention: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 72,
      borderLeftWidth: 4,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    count: {
      width: 40,
      textAlign: 'right',
      fontSize: 26,
      lineHeight: 30,
      fontVariant: ['tabular-nums'],
    },
    appointment: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 64,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    next: { backgroundColor: colors.accentSoft },
    finished: { opacity: 0.6 },
    time: { width: 52, fontSize: 17, fontVariant: ['tabular-nums'] },
    salesLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    salesCount: { fontSize: 34, lineHeight: 38, fontVariant: ['tabular-nums'] },
    amount: { color: colors.text, fontVariant: ['tabular-nums'] },
  })
);
