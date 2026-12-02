import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tCount } from '../../core/i18n/i18n';
import { useT } from '../../core/i18n/use-t';
import {
  Birthday,
  CrmSummary,
  FollowUp,
  FollowUpDue,
  FollowUpType,
  Patient,
} from '../../core/models/clinic';
import { Branch } from '../../core/models/models';
import { clinicApi } from '../../core/services/clinic-api';
import { RootStackParamList } from '../../core/services/navigation';
import { usePaged } from '../../core/services/use-paged';
import { dueLabel, dueState, todayIn } from '../../core/utils/clinic';
import { apiErrorMessage } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Avatar } from '../../shared/components/avatar/avatar';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ClinicBranchPicker } from '../../shared/components/clinic-branch-picker/clinic-branch-picker';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { colors, gutter, radius, themed } from '../../shared/theme';
import { FollowUpAction, FollowUpActionSheet } from './follow-up-action-sheet';

type Filter = 'pending' | 'today' | 'overdue' | 'upcoming' | 'all';

const FILTERS: Filter[] = ['pending', 'today', 'overdue', 'upcoming', 'all'];
const TYPES: FollowUpType[] = [
  'annual_exam',
  'contact_lens_refill',
  'warranty',
  'portal_lead',
  'reservation',
  'pickup',
  'custom',
];
const ALL_TYPES = '';
const PAGE_SIZE = 20;

const DUE_BY_FILTER: Record<Filter, FollowUpDue | undefined> = {
  pending: undefined,
  today: 'today',
  overdue: 'overdue',
  upcoming: 'upcoming',
  all: 'all',
};

const open = (url: string) => Linking.openURL(url).catch(() => undefined);

/** A quién buscar hoy: seguimientos pendientes, cumpleaños y alta de seguimientos propios. */
export function FollowUpsPage() {
  const t = useT();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<NativeStackScreenProps<RootStackParamList, 'FollowUps'>['route']>();
  const patientId = route.params?.patientId;
  const listRef = useRef<FlatList<FollowUp>>(null);

  const [branchId, setBranchId] = useState<number | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [filter, setFilter] = useState<Filter>('pending');
  const [type, setType] = useState<FollowUpType | typeof ALL_TYPES>(ALL_TYPES);
  const [summary, setSummary] = useState<CrmSummary | null>(null);
  const [birthdays, setBirthdays] = useState<Birthday[] | null>(null);
  const [focusPatient, setFocusPatient] = useState<Patient | null>(null);
  const [error, setError] = useState('');
  const [action, setAction] = useState<FollowUpAction | null>(null);
  const [target, setTarget] = useState<FollowUp | null>(null);

  const timezone =
    branches.find((branch) => branch.id === branchId)?.timezone ??
    Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = todayIn(timezone);

  useEffect(() => {
    if (!patientId) {
      setFocusPatient(null);
      return;
    }
    clinicApi
      .patient(patientId)
      .then(setFocusPatient)
      .catch(() => setFocusPatient(null));
  }, [patientId]);

  const loadSide = useCallback(async (branch: number) => {
    try {
      const [figures, upcoming] = await Promise.all([
        clinicApi.crmSummary(branch),
        clinicApi.birthdays(7, branch),
      ]);
      setSummary(figures);
      setBirthdays(upcoming);
    } catch (reason) {
      setError(apiErrorMessage(reason));
    }
  }, []);

  useEffect(() => {
    if (branchId !== null) loadSide(branchId);
  }, [branchId, loadSide]);

  const fetchPage = useCallback(
    (page: number) =>
      clinicApi.followUps({
        status: 'pending',
        due: DUE_BY_FILTER[filter],
        type: type || undefined,
        branchId: branchId ?? undefined,
        patientId,
        page,
        limit: PAGE_SIZE,
      }),
    [filter, type, branchId, patientId]
  );
  const list = usePaged(fetchPage);
  const refreshList = useRef(list.refresh);
  refreshList.current = list.refresh;
  const seen = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (seen.current) refreshList.current();
      seen.current = true;
    }, [])
  );

  const retry = () => {
    if (branchId !== null) loadSide(branchId);
    list.refresh();
  };

  const count = (option: Filter): number | null => {
    if (!summary) return null;
    if (option === 'today') return summary.followUpsToday;
    if (option === 'overdue') return summary.overdue;
    return null;
  };

  const openAction = (next: FollowUpAction, item: FollowUp | null = null) => {
    setTarget(item);
    setAction(next);
  };

  const birthdayWhen = (item: Birthday) => {
    if (item.daysUntil === 0) return t('crm.birthdays.today');
    if (item.daysUntil === 1) return t('crm.birthdays.tomorrow');
    return t('crm.birthdays.inDays', { days: item.daysUntil });
  };

  const header = (
    <View style={styles.header}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        accessibilityLabel={t('crm.filters.label')}
      >
        {FILTERS.map((option) => {
          const active = filter === option;
          const figure = count(option);
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setFilter(option)}
            >
              <AppText weight="semibold" style={active ? styles.chipTextActive : undefined}>
                {t(`crm.filters.${option}`)}
                {figure !== null ? ` ${figure}` : ''}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.filters}>
        <ClinicBranchPicker value={branchId} onChange={setBranchId} onLoaded={setBranches} />
        <Select
          pill
          label={t('crm.type')}
          value={type}
          options={[
            { value: ALL_TYPES, label: t('crm.allTypes') },
            ...TYPES.map((option) => ({ value: option, label: t(`crm.types.${option}`) })),
          ]}
          onChange={setType}
        />
      </View>
      {summary && (summary.birthdaysThisWeek || summary.uncontactedProspects) ? (
        <View style={styles.summary}>
          {summary.birthdaysThisWeek ? (
            <AppText
              variant="small"
              weight="semibold"
              accessibilityRole="link"
              style={styles.link}
              onPress={() => listRef.current?.scrollToEnd({ animated: true })}
            >
              {tCount('crm.summary.birthdays', summary.birthdaysThisWeek)}
            </AppText>
          ) : null}
          {summary.uncontactedProspects ? (
            <AppText
              variant="small"
              weight="semibold"
              accessibilityRole="link"
              style={styles.link}
              onPress={() => {
                setType('portal_lead');
                setFilter('all');
              }}
            >
              {tCount('crm.summary.prospects', summary.uncontactedProspects)}
            </AppText>
          ) : null}
        </View>
      ) : null}
      {focusPatient ? (
        <View style={styles.focus}>
          <AppText style={styles.flex}>
            {t('crm.onlyPatient', { name: focusPatient.fullName })}
          </AppText>
          <Button
            size="sm"
            variant="ghost"
            label={t('crm.seeAll')}
            onPress={() => navigation.setParams({ patientId: undefined })}
          />
        </View>
      ) : null}
      <ErrorNote message={error || list.error} />
    </View>
  );

  const empty = list.loading ? (
    <View style={styles.skeletons}>
      {[1, 2, 3].map((n) => (
        <Skeleton key={n} style={styles.skeleton} />
      ))}
    </View>
  ) : list.error ? null : (
    <Card style={styles.gap}>
      <AppText variant="h3">{t('crm.empty.title')}</AppText>
      <AppText style={styles.muted}>{t('crm.empty.body')}</AppText>
    </Card>
  );

  const footer = (
    <View style={styles.footer}>
      {list.loadingMore ? <ActivityIndicator color={colors.brandText} /> : null}
      <AppText variant="h2" accessibilityRole="header">
        {t('crm.birthdays.title')}
      </AppText>
      {birthdays ? (
        birthdays.length ? (
          <Card flush>
            {birthdays.map((item, index) => (
              <View key={item.patient.id} style={[styles.birthday, index > 0 && styles.divider]}>
                <Avatar name={item.patient.fullName} size={40} colorKey={item.patient.id} />
                <Pressable
                  accessibilityRole="button"
                  style={styles.flex}
                  onPress={() => navigation.navigate('Patient', { id: item.patient.id })}
                >
                  <AppText weight="semibold" numberOfLines={1}>
                    {item.patient.fullName}
                  </AppText>
                  <AppText variant="small" style={styles.muted}>
                    {birthdayWhen(item)} · {t('crm.birthdays.turns', { age: item.turns })}
                  </AppText>
                </Pressable>
                {item.whatsapp ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    label={t('crm.birthdays.send')}
                    onPress={() => open(item.whatsapp?.link ?? '')}
                  />
                ) : null}
              </View>
            ))}
          </Card>
        ) : (
          <AppText style={styles.muted}>{t('crm.birthdays.empty')}</AppText>
        )
      ) : (
        <Skeleton style={styles.skeleton} />
      )}
    </View>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.title}>
          <View style={styles.flex}>
            <AppText variant="h1" accessibilityRole="header">
              {t('crm.title')}
            </AppText>
            <AppText style={styles.muted}>{t('crm.lead')}</AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('crm.new.button')}
            style={({ pressed }) => [styles.add, pressed && styles.pressed]}
            onPress={() => openAction('create')}
          >
            <Icon name="plus" size={24} color={colors.onBrand} />
          </Pressable>
        </View>
        <FlatList
          ref={listRef}
          data={list.loading ? [] : list.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={empty ?? undefined}
          ListFooterComponent={footer}
          ItemSeparatorComponent={Separator}
          renderItem={({ item }) => (
            <FollowUpCard
              item={item}
              today={today}
              onOpenPatient={(id) => navigation.navigate('Patient', { id })}
              onAction={(next) => openAction(next, item)}
            />
          )}
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.5}
          refreshing={list.refreshing}
          onRefresh={retry}
        />
        <FollowUpActionSheet
          action={action}
          target={target}
          today={today}
          onClose={() => setAction(null)}
          onSaved={() => {
            setAction(null);
            retry();
          }}
        />
      </SafeAreaView>
    </Screen>
  );
}

function FollowUpCard({
  item,
  today,
  onOpenPatient,
  onAction,
}: {
  item: FollowUp;
  today: string;
  onOpenPatient: (patientId: number) => void;
  onAction: (action: FollowUpAction) => void;
}) {
  const t = useT();
  const kind = dueState(item.dueOn, today).kind;
  const person = item.patient;
  return (
    <Card style={styles.gap}>
      <View style={styles.cardHead}>
        {person ? <Avatar name={person.fullName} size={40} colorKey={person.id} /> : null}
        <View style={styles.flex}>
          <View style={styles.nameLine}>
            {person ? (
              <Pressable accessibilityRole="button" onPress={() => onOpenPatient(person.id)}>
                <AppText weight="semibold">{person.fullName}</AppText>
              </Pressable>
            ) : null}
            <Badge tone="neutral" label={t(`crm.types.${item.type}`)} />
          </View>
          {item.note ? <AppText style={styles.muted}>{item.note}</AppText> : null}
          <AppText
            variant="small"
            style={
              kind === 'overdue' ? styles.danger : kind === 'today' ? styles.warn : styles.muted
            }
          >
            {dueLabel(item.dueOn, today)}
          </AppText>
        </View>
      </View>
      <View style={styles.actions}>
        {item.whatsapp ? (
          <Button
            size="sm"
            variant="secondary"
            icon="chat-bubble-left-right"
            label={t('crm.whatsapp')}
            onPress={() => open(item.whatsapp?.link ?? '')}
          />
        ) : (
          <AppText variant="small" style={styles.subtle}>
            {person?.phone ? t('crm.noConsent') : t('crm.noPhone')}
          </AppText>
        )}
        <Button
          size="sm"
          variant="dark"
          label={t('crm.actions.done')}
          onPress={() => onAction('done')}
        />
        <Button
          size="sm"
          variant="ghost"
          label={t('crm.actions.snooze')}
          onPress={() => onAction('snooze')}
        />
        <Button
          size="sm"
          variant="ghost"
          label={t('crm.actions.dismiss')}
          onPress={() => onAction('dismiss')}
        />
      </View>
    </Card>
  );
}

const Separator = () => <View style={styles.separator} />;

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
    scroll: { paddingHorizontal: gutter, paddingBottom: 40 },
    header: { gap: 12, marginBottom: 16 },
    chips: { gap: 8 },
    chip: {
      minHeight: 40,
      justifyContent: 'center',
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
      paddingHorizontal: 16,
    },
    chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
    chipTextActive: { color: colors.onBrand },
    filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    summary: { gap: 4 },
    link: { color: colors.brandText },
    focus: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderRadius: radius.md,
      backgroundColor: colors.infoSoft,
      padding: 12,
    },
    muted: { color: colors.muted },
    subtle: { color: colors.subtle },
    danger: { color: colors.dangerText },
    warn: { color: colors.warningText },
    separator: { height: 12 },
    skeletons: { gap: 12 },
    skeleton: { height: 110, borderRadius: radius.lg },
    gap: { gap: 12 },
    cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    nameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    footer: { gap: 12, marginTop: 32 },
    birthday: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
    divider: { borderTopWidth: 1, borderTopColor: colors.border },
  })
);
