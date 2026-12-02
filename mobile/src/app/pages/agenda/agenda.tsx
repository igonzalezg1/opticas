import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tCount } from '../../core/i18n/i18n';
import { useT } from '../../core/i18n/use-t';
import { Appointment, AppointmentList, AppointmentStatus, Day } from '../../core/models/clinic';
import { Branch, StaffOption } from '../../core/models/models';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { clinicApi } from '../../core/services/clinic-api';
import { useLiveRefresh } from '../../core/services/live-refresh';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { addDays, dayNumber, weekdayInitials, weekOf } from '../../core/utils/calendar';
import {
  appointmentName,
  canEditExams,
  countsByDay,
  groupByDay,
  isOptometrist,
  todayIn,
  weekRange,
} from '../../core/utils/clinic';
import { clockTime } from '../../core/utils/dates';
import { apiErrorMessage } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ClinicBranchPicker } from '../../shared/components/clinic-branch-picker/clinic-branch-picker';
import { ClinicDayPicker } from '../../shared/components/clinic-day-picker/clinic-day-picker';
import { ClinicStatusBadge } from '../../shared/components/clinic-status-badge/clinic-status-badge';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { colors, gutter, radius, themed } from '../../shared/theme';
import { AppointmentSheet } from './appointment-sheet';

const ALL_OPTOMETRISTS = 0;

const NEXT_ACTION: Partial<Record<AppointmentStatus, AppointmentStatus>> = {
  scheduled: 'confirmed',
  confirmed: 'arrived',
  arrived: 'done',
};

/** Agenda del día por sucursal y optometrista, con la tira de la semana. */
export function AgendaPage() {
  const t = useT();
  const toasts = useToasts();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<NativeStackScreenProps<RootStackParamList, 'Agenda'>['route']>();
  const requested = route.params?.date;
  const canExam = canEditExams(user?.role);

  const [branchId, setBranchId] = useState<number | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [optometristId, setOptometristId] = useState(ALL_OPTOMETRISTS);
  const [selected, setSelected] = useState<Day>('');
  const [list, setList] = useState<AppointmentList | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState<Appointment | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    api
      .staffOptions()
      .then(setStaff)
      .catch(() => setStaff([]));
  }, []);

  const timezone =
    list?.timezone ??
    branches.find((branch) => branch.id === branchId)?.timezone ??
    Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = todayIn(timezone);

  useEffect(() => {
    if (requested) setSelected(requested);
  }, [requested]);

  useEffect(() => {
    if (branchId === null || selected) return;
    const zone = branches.find((branch) => branch.id === branchId)?.timezone;
    setSelected(requested || todayIn(zone ?? timezone));
  }, [branchId, branches, selected, requested, timezone]);

  const range = weekRange(selected || today);

  const load = useCallback(async (branch: number, optometrist: number, from: Day, to: Day) => {
    setError('');
    try {
      setList(
        await clinicApi.appointments({
          branchId: branch,
          from,
          to,
          optometristId: optometrist || undefined,
        })
      );
      loaded.current = true;
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  const ready = branchId !== null && selected !== '';
  const reload = useCallback(
    () => (ready ? load(branchId, optometristId, range.from, range.to) : Promise.resolve()),
    [ready, branchId, optometristId, range.from, range.to, load]
  );

  useEffect(() => {
    reload();
  }, [reload]);

  useLiveRefresh(
    ['appointment.updated'],
    () => {
      if (loaded.current) return reload();
    },
    (event) => event.branchId === branchId
  );

  const items = useMemo(() => list?.items ?? [], [list]);
  const byDay = useMemo(() => groupByDay(items, timezone), [items, timezone]);
  const counts = useMemo(() => countsByDay(items, timezone), [items, timezone]);
  const dayItems = byDay[selected] ?? [];
  const optometrists = staff.filter(isOptometrist);

  const replace = (updated: Appointment) => {
    setList((previous) =>
      previous
        ? {
            ...previous,
            items: previous.items.map((item) => (item.id === updated.id ? updated : item)),
          }
        : previous
    );
    setCurrent((open) => (open?.id === updated.id ? updated : open));
  };

  const advance = async (item: Appointment, status: AppointmentStatus) => {
    if (busyId !== null) return;
    setBusyId(item.id);
    setError('');
    try {
      replace(await clinicApi.setAppointmentStatus(item.id, status));
      toasts.success(t(`agenda.statusDone.${status}`));
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setBusyId(null);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  const days = weekOf(selected || today);
  const initials = weekdayInitials();

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.title}>
          <View style={styles.flex}>
            <AppText variant="h1" accessibilityRole="header">
              {t('agenda.title')}
            </AppText>
            <AppText style={styles.muted}>{t('agenda.lead')}</AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('agenda.newAppointment')}
            style={({ pressed }) => [styles.add, pressed && styles.pressed]}
            onPress={() => navigation.navigate('NewAppointment', { date: selected || undefined })}
          >
            <Icon name="plus" size={24} color={colors.onBrand} />
          </Pressable>
        </View>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        >
          <View style={styles.filters}>
            <ClinicBranchPicker value={branchId} onChange={setBranchId} onLoaded={setBranches} />
            {optometrists.length > 1 ? (
              <Select
                pill
                label={t('agenda.optometrist')}
                value={optometristId}
                options={[
                  { value: ALL_OPTOMETRISTS, label: t('agenda.allOptometrists') },
                  ...optometrists.map((member) => ({ value: member.id, label: member.name })),
                ]}
                onChange={setOptometristId}
              />
            ) : null}
          </View>

          {selected ? (
            <>
              <View style={styles.dayBar}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('agenda.previous')}
                  style={styles.round}
                  onPress={() => setSelected(addDays(selected, -1))}
                >
                  <Icon name="chevron-left" size={18} color={colors.text} />
                </Pressable>
                <ClinicDayPicker
                  style={styles.flex}
                  label={t('common.date')}
                  value={selected}
                  today={today}
                  onChange={setSelected}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('agenda.next')}
                  style={styles.round}
                  onPress={() => setSelected(addDays(selected, 1))}
                >
                  <Icon name="chevron-right" size={18} color={colors.text} />
                </Pressable>
              </View>
              {selected !== today ? (
                <Button
                  size="sm"
                  variant="ghost"
                  label={t('common.today')}
                  style={styles.todayButton}
                  onPress={() => setSelected(today)}
                />
              ) : null}
              <Card flush style={styles.week}>
                {days.map((day, index) => {
                  const active = day === selected;
                  const count = counts[day] ?? 0;
                  return (
                    <Pressable
                      key={day}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`${day} ${tCount(
                        'shared.calendarGrid.appointments',
                        count
                      )}`}
                      style={[styles.weekDay, active && styles.weekDayActive]}
                      onPress={() => setSelected(day)}
                    >
                      <AppText variant="small" style={[styles.muted, active && styles.onBrand]}>
                        {initials[index]}
                      </AppText>
                      <AppText
                        weight={day === today ? 'bold' : 'semibold'}
                        style={[styles.weekNumber, active && styles.onBrand]}
                      >
                        {dayNumber(day)}
                      </AppText>
                      <View
                        style={[styles.dot, count > 0 && styles.dotOn, active && styles.dotActive]}
                      />
                    </Pressable>
                  );
                })}
              </Card>
            </>
          ) : null}

          <ErrorNote message={error} />

          {loading ? (
            <View style={styles.gap}>
              {[1, 2, 3].map((n) => (
                <Skeleton key={n} style={styles.skeleton} />
              ))}
            </View>
          ) : selected ? (
            dayItems.length ? (
              <View style={styles.gap} accessibilityLiveRegion="polite">
                {dayItems.map((item) => {
                  const action = NEXT_ACTION[item.status];
                  const dimmed =
                    item.status === 'cancelled' ||
                    item.status === 'no_show' ||
                    item.status === 'done';
                  return (
                    <Card key={item.id} flush style={dimmed ? styles.dimmed : undefined}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${clockTime(
                          item.startsAt,
                          timezone
                        )} ${appointmentName(item)}`}
                        style={({ pressed }) => [styles.appointment, pressed && styles.pressed]}
                        onPress={() => setCurrent(item)}
                      >
                        <View style={styles.times}>
                          <AppText weight="bold" style={styles.time}>
                            {clockTime(item.startsAt, timezone)}
                          </AppText>
                          <AppText variant="small" style={[styles.muted, styles.tabular]}>
                            {clockTime(item.endsAt, timezone)}
                          </AppText>
                        </View>
                        <View style={styles.flex}>
                          <AppText
                            weight="semibold"
                            numberOfLines={1}
                            style={item.status === 'cancelled' ? styles.struck : undefined}
                          >
                            {appointmentName(item)}
                          </AppText>
                          <AppText variant="small" style={styles.muted} numberOfLines={1}>
                            {t(`agenda.types.${item.type}`)}
                            {item.optometrist?.name ? ` · ${item.optometrist.name}` : ''}
                            {item.patient ? '' : ` · ${t('agenda.notPatient')}`}
                          </AppText>
                          <View style={styles.badgeRow}>
                            <ClinicStatusBadge status={item.status} />
                          </View>
                        </View>
                      </Pressable>
                      {action ? (
                        <View style={styles.quickAction}>
                          <Button
                            size="sm"
                            variant="secondary"
                            label={t(`agenda.statusAction.${action}`)}
                            disabled={busyId !== null}
                            onPress={() => advance(item, action)}
                          />
                        </View>
                      ) : null}
                    </Card>
                  );
                })}
              </View>
            ) : (
              <Card style={styles.gap}>
                <AppText variant="h3">{t('agenda.empty.day')}</AppText>
                <AppText style={styles.muted}>{t('agenda.empty.body')}</AppText>
                <Button
                  variant="secondary"
                  label={t('agenda.newAppointment')}
                  onPress={() => navigation.navigate('NewAppointment', { date: selected })}
                />
              </Card>
            )
          ) : null}
        </ScrollView>

        <AppointmentSheet
          appointment={current}
          timezone={timezone}
          today={today}
          canExam={canExam}
          onClose={() => setCurrent(null)}
          onChanged={replace}
          onReload={() => {
            reload();
          }}
        />
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    title: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: gutter,
      paddingTop: 8,
      paddingBottom: 12,
    },
    add: {
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.brand,
    },
    pressed: { opacity: 0.7 },
    flex: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40, gap: 14 },
    filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    muted: { color: colors.muted },
    tabular: { fontVariant: ['tabular-nums'] },
    onBrand: { color: colors.onBrand },
    dayBar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    round: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    todayButton: { alignSelf: 'flex-start' },
    week: { flexDirection: 'row', padding: 6 },
    weekDay: {
      flex: 1,
      alignItems: 'center',
      gap: 2,
      borderRadius: radius.md,
      paddingVertical: 8,
    },
    weekDayActive: { backgroundColor: colors.brand },
    weekNumber: { fontSize: 17, fontVariant: ['tabular-nums'] },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'transparent' },
    dotOn: { backgroundColor: colors.accent },
    dotActive: { backgroundColor: colors.accent },
    gap: { gap: 12 },
    skeleton: { height: 92, borderRadius: radius.lg },
    dimmed: { opacity: 0.6 },
    appointment: { flexDirection: 'row', gap: 14, padding: 14 },
    times: { width: 56 },
    time: { fontSize: 17, lineHeight: 24, fontVariant: ['tabular-nums'] },
    badgeRow: { marginTop: 6 },
    struck: { textDecorationLine: 'line-through' },
    quickAction: { alignItems: 'flex-start', paddingHorizontal: 14, paddingBottom: 14 },
  })
);
