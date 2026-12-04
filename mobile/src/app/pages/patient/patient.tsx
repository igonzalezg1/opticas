import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../core/i18n/use-t';
import { Exam, Patient, PatientDetail, TimelineItem } from '../../core/models/clinic';
import { Branch } from '../../core/models/models';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { clinicApi } from '../../core/services/clinic-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { canEditExams, dayIn } from '../../core/utils/clinic';
import { calendarDate, longDate, sessionWhen } from '../../core/utils/dates';
import { apiErrorMessage } from '../../core/utils/format';
import { formatPhone, pesos, whatsappLink } from '../../core/utils/mexico';
import { describeEye, describePrescription } from '../../core/utils/prescription';
import { AppText } from '../../shared/components/app-text/app-text';
import { Avatar } from '../../shared/components/avatar/avatar';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import {
  canOpenSection,
  openNewSale,
  openScreen,
} from '../../shared/components/clinic-links/clinic-links';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { PatientForm } from '../../shared/components/patient-form/patient-form';
import { Screen } from '../../shared/components/screen/screen';
import { Segmented } from '../../shared/components/segmented/segmented';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { colors, gutter, radius, themed } from '../../shared/theme';
import { TIMELINE_ICONS, timelineTarget } from './timeline-target';

type Tab = 'exams' | 'timeline' | 'data' | 'history';

/** Ficha del paciente: resumen, exámenes, historial, datos y antecedentes. */
export function PatientPage() {
  const t = useT();
  const toasts = useToasts();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<NativeStackScreenProps<RootStackParamList, 'Patient'>['route']>();
  const id = route.params.id;
  const role = user?.role;
  const canExam = canEditExams(role);
  const isOwner = role === 'owner';
  const canSell = canOpenSection(role, 'sales');

  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [signing, setSigning] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [exams, setExams] = useState<Exam[] | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tabError, setTabError] = useState('');
  const [tab, setTab] = useState<Tab>('exams');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const loaded = useRef(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [detail, allBranches, patientExams] = await Promise.all([
        clinicApi.patient(id),
        api.branches(),
        clinicApi.patientExams(id),
      ]);
      setPatient(detail);
      setBranches(allBranches);
      setExams(patientExams);
      setTimeline(null);
      loaded.current = true;
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    setTab('exams');
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      if (loaded.current) load();
    }, [load])
  );

  useEffect(() => {
    if (tab !== 'timeline' || timeline !== null) return;
    setTabError('');
    clinicApi
      .patientTimeline(id)
      .then(setTimeline)
      .catch((reason: unknown) => setTabError(apiErrorMessage(reason)));
  }, [tab, timeline, id]);

  const timezone =
    branches.find((branch) => branch.id === patient?.branchId)?.timezone ??
    branches[0]?.timezone ??
    Intl.DateTimeFormat().resolvedOptions().timeZone;

  const onSaved = (saved: Patient) => {
    setPatient((current) => (current ? { ...current, ...saved } : current));
    toasts.success(t('patients.detail.saved'));
  };

  const remove = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await clinicApi.deletePatient(id);
      toasts.success(t('patients.detail.delete.done'));
      navigation.goBack();
    } catch (reason) {
      setConfirmingDelete(false);
      setTabError(apiErrorMessage(reason));
    } finally {
      setDeleting(false);
    }
  };

  const openTimeline = (item: TimelineItem) => {
    const target = timelineTarget(item, timezone);
    openScreen(navigation, target.name, target.params);
  };

  const details = patient
    ? [
        patient.occupation,
        patient.birthDate ? calendarDate(patient.birthDate) : null,
        patient.email,
      ].filter((item): item is string => !!item)
    : [];

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={patient?.fullName ?? t('patients.title')} />
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            scrollEnabled={!signing}
          >
            <ErrorNote message={error} />
            {loading ? (
              <View style={styles.block}>
                <Skeleton style={styles.skeletonHead} />
                <Skeleton style={styles.skeletonCard} />
                <Skeleton style={styles.skeletonCard} />
              </View>
            ) : patient ? (
              <>
                <View style={styles.head}>
                  <Avatar name={patient.fullName} size={64} colorKey={patient.id} />
                  <View style={styles.flex}>
                    <View style={styles.nameLine}>
                      <AppText variant="h2" style={styles.name} numberOfLines={2}>
                        {patient.fullName}
                      </AppText>
                      {patient.isProspect ? (
                        <Badge tone="info" label={t('patients.prospect')} />
                      ) : null}
                    </View>
                    <AppText style={styles.muted}>
                      {patient.summary.age !== null
                        ? `${t('patients.age', { age: patient.summary.age })} · `
                        : ''}
                      {patient.phone ? formatPhone(patient.phone) : t('patients.noPhone')}
                    </AppText>
                    {details.length ? (
                      <AppText variant="small" style={styles.muted}>
                        {details.join(' · ')}
                      </AppText>
                    ) : null}
                  </View>
                </View>

                <View style={styles.actions}>
                  {canExam ? (
                    <Button
                      size="sm"
                      icon="eye"
                      label={t('patients.detail.actions.newExam')}
                      onPress={() => navigation.navigate('NewExam', { patientId: patient.id })}
                    />
                  ) : null}
                  {canSell ? (
                    <Button
                      size="sm"
                      variant={canExam ? 'secondary' : 'primary'}
                      icon="shopping-bag"
                      label={t('patients.detail.actions.newSale')}
                      onPress={() => openNewSale(navigation, { patientId: patient.id })}
                    />
                  ) : null}
                  <Button
                    size="sm"
                    variant="secondary"
                    icon="calendar-days"
                    label={t('patients.detail.actions.newAppointment')}
                    onPress={() => navigation.navigate('NewAppointment', { patientId: patient.id })}
                  />
                  {patient.phone ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon="chat-bubble-left-right"
                      label={t('patients.detail.actions.whatsapp')}
                      onPress={() =>
                        Linking.openURL(whatsappLink(patient.phone ?? '')).catch(() => undefined)
                      }
                    />
                  ) : null}
                </View>

                <Card flush accessibilityLabel={t('patients.detail.summary.title')}>
                  <View style={styles.rx}>
                    <AppText variant="overline" style={styles.muted}>
                      {t('patients.detail.summary.lastRx')}
                    </AppText>
                    {patient.summary.lastExam ? (
                      <>
                        <AppText weight="semibold" style={styles.rxLine}>
                          <AppText style={styles.eyeTag}>OD </AppText>
                          {describeEye(patient.summary.lastExam.prescription.od)}
                        </AppText>
                        <AppText weight="semibold" style={styles.rxLine}>
                          <AppText style={styles.eyeTag}>OI </AppText>
                          {describeEye(patient.summary.lastExam.prescription.os)}
                        </AppText>
                        <AppText
                          variant="small"
                          weight="semibold"
                          accessibilityRole="link"
                          style={styles.link}
                          onPress={() =>
                            navigation.navigate('Exam', { id: patient.summary.lastExam?.id ?? 0 })
                          }
                        >
                          {t('patients.detail.summary.lastRxOn', {
                            date: longDate(patient.summary.lastExam.examinedAt, timezone),
                          })}
                        </AppText>
                      </>
                    ) : (
                      <AppText style={styles.muted}>{t('patients.detail.summary.noRx')}</AppText>
                    )}
                  </View>
                  <View style={styles.facts}>
                    <Fact
                      label={t('patients.detail.summary.balance')}
                      value={
                        patient.summary.pendingBalance > 0
                          ? pesos(patient.summary.pendingBalance)
                          : t('patients.detail.summary.noBalance')
                      }
                      warn={patient.summary.pendingBalance > 0}
                    />
                    <Fact
                      label={t('patients.detail.summary.nextAppointment')}
                      value={
                        patient.summary.nextAppointment
                          ? sessionWhen(patient.summary.nextAppointment.startsAt, timezone)
                          : t('patients.detail.summary.noAppointment')
                      }
                      onPress={
                        patient.summary.nextAppointment
                          ? () =>
                              navigation.navigate('Agenda', {
                                date: dayIn(
                                  patient.summary.nextAppointment?.startsAt ?? '',
                                  timezone
                                ),
                              })
                          : undefined
                      }
                    />
                    <Fact
                      label={t('patients.detail.summary.followUps')}
                      value={String(patient.summary.pendingFollowUps)}
                      onPress={
                        patient.summary.pendingFollowUps
                          ? () => navigation.navigate('FollowUps', { patientId: patient.id })
                          : undefined
                      }
                    />
                    <Fact
                      label={t('patients.detail.summary.reservations')}
                      value={String(patient.summary.activeReservations)}
                    />
                    <Fact
                      label={t('patients.detail.summary.sales')}
                      value={String(patient.summary.salesCount)}
                    />
                  </View>
                </Card>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.tabs}
                >
                  <Segmented<Tab>
                    style={styles.segmented}
                    accessibilityLabel={t('patients.detail.sections')}
                    value={tab}
                    options={[
                      { value: 'exams', label: t('patients.detail.tabs.exams') },
                      { value: 'timeline', label: t('patients.detail.tabs.timeline') },
                      { value: 'data', label: t('patients.detail.tabs.data') },
                      { value: 'history', label: t('patients.detail.tabs.history') },
                    ]}
                    onChange={setTab}
                  />
                </ScrollView>
                <ErrorNote message={tabError} />

                {tab === 'exams' ? (
                  exams && exams.length ? (
                    <Card flush>
                      {exams.map((exam, index) => (
                        <Pressable
                          key={exam.id}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            styles.examRow,
                            index > 0 && styles.divider,
                            pressed && styles.pressed,
                          ]}
                          onPress={() => navigation.navigate('Exam', { id: exam.id })}
                        >
                          <View style={styles.flex}>
                            <AppText weight="semibold">
                              {calendarDate(dayIn(exam.examinedAt, timezone))}
                              {exam.optometrist.name ? (
                                <AppText variant="small" style={styles.muted}>
                                  {`  ${exam.optometrist.name}`}
                                </AppText>
                              ) : null}
                            </AppText>
                            {exam.reason ? (
                              <AppText variant="small" style={styles.muted} numberOfLines={1}>
                                {exam.reason}
                              </AppText>
                            ) : null}
                            <AppText weight="medium" style={styles.rxSummary}>
                              {describePrescription(exam.prescription)}
                            </AppText>
                          </View>
                          <Icon name="chevron-right" size={18} color={colors.subtle} />
                        </Pressable>
                      ))}
                    </Card>
                  ) : (
                    <Card style={styles.gap}>
                      <AppText variant="h3">{t('patients.detail.exams.empty')}</AppText>
                      <AppText style={styles.muted}>{t('patients.detail.exams.emptyBody')}</AppText>
                      {canExam ? (
                        <Button
                          variant="secondary"
                          label={t('patients.detail.actions.newExam')}
                          onPress={() => navigation.navigate('NewExam', { patientId: patient.id })}
                        />
                      ) : null}
                    </Card>
                  )
                ) : null}

                {tab === 'timeline' ? (
                  timeline ? (
                    timeline.length ? (
                      <Card flush>
                        {timeline.map((item, index) => (
                          <Pressable
                            key={`${item.type}-${item.id}`}
                            accessibilityRole="button"
                            style={({ pressed }) => [
                              styles.timelineRow,
                              index > 0 && styles.divider,
                              pressed && styles.pressed,
                            ]}
                            onPress={() => openTimeline(item)}
                          >
                            <View style={styles.iconBox}>
                              <Icon
                                name={TIMELINE_ICONS[item.type]}
                                size={18}
                                color={colors.accentText}
                              />
                            </View>
                            <View style={styles.flex}>
                              <AppText weight="semibold">{item.title}</AppText>
                              {item.detail ? (
                                <AppText variant="small" style={styles.muted}>
                                  {item.detail}
                                </AppText>
                              ) : null}
                              <AppText variant="small" style={styles.subtle}>
                                {t(`patients.detail.timeline.types.${item.type}`)} ·{' '}
                                {longDate(item.at, timezone)}
                              </AppText>
                            </View>
                            <Icon name="chevron-right" size={18} color={colors.subtle} />
                          </Pressable>
                        ))}
                      </Card>
                    ) : (
                      <Card style={styles.gap}>
                        <AppText variant="h3">{t('patients.detail.timeline.empty')}</AppText>
                        <AppText style={styles.muted}>
                          {t('patients.detail.timeline.emptyBody')}
                        </AppText>
                      </Card>
                    )
                  ) : tabError ? null : (
                    <View style={styles.block}>
                      <Skeleton style={styles.skeletonRow} />
                      <Skeleton style={styles.skeletonRow} />
                      <Skeleton style={styles.skeletonRow} />
                    </View>
                  )
                ) : null}

                {tab === 'data' ? (
                  <>
                    <PatientForm
                      patient={patient}
                      mode="data"
                      onSaved={onSaved}
                      onSigning={setSigning}
                      onCancel={() => setTab('exams')}
                      onOpenPatient={(other) => navigation.push('Patient', { id: other })}
                    />
                    {isOwner ? (
                      <View style={styles.danger}>
                        <AppText variant="h3">{t('patients.detail.delete.title')}</AppText>
                        <AppText style={styles.muted}>{t('patients.detail.delete.hint')}</AppText>
                        <Button
                          variant="danger"
                          label={t('patients.detail.delete.button')}
                          onPress={() => setConfirmingDelete(true)}
                        />
                      </View>
                    ) : null}
                  </>
                ) : null}

                {tab === 'history' ? (
                  <PatientForm
                    patient={patient}
                    mode="history"
                    onSaved={onSaved}
                    onCancel={() => setTab('exams')}
                    onOpenPatient={(other) => navigation.push('Patient', { id: other })}
                  />
                ) : null}
              </>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>

        <Modal
          open={confirmingDelete}
          title={t('patients.detail.delete.confirmTitle', { name: patient?.fullName ?? '' })}
          onClose={() => setConfirmingDelete(false)}
        >
          <View style={styles.gap}>
            <AppText style={styles.muted}>{t('patients.detail.delete.confirmBody')}</AppText>
            <Button
              variant="danger"
              label={t('patients.detail.delete.confirm')}
              disabled={deleting}
              onPress={remove}
            />
            <Button
              variant="ghost"
              label={t('common.cancel')}
              onPress={() => setConfirmingDelete(false)}
            />
          </View>
        </Modal>
      </SafeAreaView>
    </Screen>
  );
}

function Fact({
  label,
  value,
  warn = false,
  onPress,
}: {
  label: string;
  value: string;
  warn?: boolean;
  onPress?: () => void;
}) {
  return (
    <View style={styles.fact}>
      <AppText style={styles.muted}>{label}</AppText>
      <AppText
        weight="semibold"
        accessibilityRole={onPress ? 'link' : undefined}
        onPress={onPress}
        style={[styles.factValue, warn && styles.warn, onPress && styles.link]}
      >
        {value}
      </AppText>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 48, gap: 20 },
    block: { gap: 12 },
    gap: { gap: 12 },
    flex: { flex: 1 },
    muted: { color: colors.muted },
    subtle: { color: colors.subtle },
    link: { color: colors.brandText },
    warn: { color: colors.warningText },
    pressed: { opacity: 0.6 },
    divider: { borderTopWidth: 1, borderTopColor: colors.border },
    skeletonHead: { height: 72 },
    skeletonCard: { height: 140, borderRadius: radius.lg },
    skeletonRow: { height: 64, borderRadius: radius.lg },
    head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    nameLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    name: { flexShrink: 1 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    rx: { gap: 4, padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
    rxLine: { fontSize: 17, fontVariant: ['tabular-nums'] },
    eyeTag: { fontSize: 13, color: colors.muted },
    facts: { gap: 10, padding: 16 },
    fact: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 16,
    },
    factValue: { textAlign: 'right', flexShrink: 1, fontVariant: ['tabular-nums'] },
    tabs: { minWidth: '100%' },
    segmented: { minWidth: 420 },
    examRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
    rxSummary: { marginTop: 6, fontVariant: ['tabular-nums'] },
    timelineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14 },
    iconBox: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      backgroundColor: colors.accentSoft,
    },
    danger: { gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 20 },
  })
);
