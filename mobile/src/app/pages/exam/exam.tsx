import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../core/i18n/use-t';
import { Exam, ExamPrint } from '../../core/models/clinic';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { clinicApi } from '../../core/services/clinic-api';
import { RootStackParamList } from '../../core/services/navigation';
import { canEditExams } from '../../core/utils/clinic';
import { calendarDate, longDate } from '../../core/utils/dates';
import { apiErrorMessage } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { canOpenSection, openNewSale } from '../../shared/components/clinic-links/clinic-links';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { examShareText } from '../../shared/components/exam-print/exam-share-text';
import { ExamPrintPreview } from '../../shared/components/exam-print/exam-print-preview';
import { ExamRxTable } from '../../shared/components/exam-rx-table/exam-rx-table';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Segmented } from '../../shared/components/segmented/segmented';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { colors, gutter, radius, themed } from '../../shared/theme';

type Tab = 'exam' | 'rx';

const ACUITY_ROWS = [
  'odUncorrected',
  'osUncorrected',
  'odCorrected',
  'osCorrected',
  'bothCorrected',
  'near',
] as const;

/** Examen de la vista: consulta, receta para compartir y salto a la venta. */
export function ExamPage() {
  const t = useT();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<NativeStackScreenProps<RootStackParamList, 'Exam'>['route']>();
  const id = route.params.id;
  const canEdit = canEditExams(user?.role);
  const canSell = canOpenSection(user?.role, 'sales');

  const [exam, setExam] = useState<Exam | null>(null);
  const [print, setPrint] = useState<ExamPrint | null>(null);
  const [stateName, setStateName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('exam');
  const loaded = useRef(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [examData, printData, states] = await Promise.all([
        clinicApi.exam(id),
        clinicApi.examPrint(id),
        api.states().catch(() => []),
      ]);
      setExam(examData);
      setPrint(printData);
      setStateName(states.find((state) => state.code === printData.branch.state)?.name ?? '');
      loaded.current = true;
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      if (loaded.current) load();
    }, [load])
  );

  const timezone = print?.branch.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const acuity = exam
    ? ACUITY_ROWS.filter((key) => !!exam.acuity[key]).map((key) => ({
        key,
        value: exam.acuity[key] as string,
      }))
    : [];
  const keratometry = exam?.keratometry
    ? [
        {
          eye: 'od',
          k1: exam.keratometry.odK1,
          k2: exam.keratometry.odK2,
          axis: exam.keratometry.odAxis,
        },
        {
          eye: 'os',
          k1: exam.keratometry.osK1,
          k2: exam.keratometry.osK2,
          axis: exam.keratometry.osAxis,
        },
      ].filter((row) => row.k1 != null || row.k2 != null || row.axis != null)
    : [];
  const lens = exam?.contactLens;
  const lensEyes = lens
    ? [
        { eye: 'od' as const, data: lens.od },
        { eye: 'os' as const, data: lens.os },
      ].filter(({ data }) =>
        Object.values(data).some((item) => item !== null && item !== undefined)
      )
    : [];

  const share = async () => {
    if (!print) return;
    try {
      await Share.share({
        message: examShareText(print, stateName),
        title: t('exams.print.title'),
      });
    } catch {
      return;
    }
  };

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader
          title={exam ? longDate(exam.examinedAt, timezone) : t('exams.detail.overline')}
          subtitle={t('exams.detail.overline')}
        />
        <ScrollView contentContainerStyle={styles.scroll}>
          <ErrorNote message={error} />
          {loading ? (
            <View style={styles.gap}>
              <Skeleton style={styles.skeletonHead} />
              <Skeleton style={styles.skeletonCard} />
              <Skeleton style={styles.skeletonCard} />
            </View>
          ) : exam ? (
            <>
              <View style={styles.gap}>
                <AppText style={styles.muted}>
                  {print?.patient.fullName}
                  {exam.optometrist.name ? ` · ${exam.optometrist.name}` : ''}
                </AppText>
                {exam.reason ? (
                  <AppText variant="small" style={styles.muted}>
                    {exam.reason}
                  </AppText>
                ) : null}
              </View>
              <View style={styles.actions}>
                <Button size="sm" icon="share" label={t('exams.detail.share')} onPress={share} />
                {canSell ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon="shopping-bag"
                    label={t('exams.detail.sell')}
                    onPress={() =>
                      openNewSale(navigation, { patientId: exam.patientId, examId: exam.id })
                    }
                  />
                ) : null}
                {canEdit ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon="pencil-square"
                    label={t('common.edit')}
                    onPress={() => navigation.navigate('EditExam', { id: exam.id })}
                  />
                ) : null}
              </View>
              <Segmented<Tab>
                accessibilityLabel={t('exams.detail.sections')}
                value={tab}
                options={[
                  { value: 'exam', label: t('exams.detail.tabs.exam') },
                  { value: 'rx', label: t('exams.detail.tabs.rx') },
                ]}
                onChange={setTab}
              />

              {tab === 'exam' ? (
                <>
                  <Section title={t('exams.detail.final')} big>
                    <Card>
                      <ExamRxTable
                        prescription={exam.prescription}
                        large
                        caption={t('exams.detail.final')}
                      />
                    </Card>
                  </Section>
                  {exam.previousPrescription ? (
                    <Section title={t('exams.detail.previous')}>
                      <Card>
                        <ExamRxTable
                          prescription={exam.previousPrescription}
                          caption={t('exams.detail.previous')}
                        />
                      </Card>
                    </Section>
                  ) : null}
                  {acuity.length ? (
                    <Section title={t('exams.detail.acuity')}>
                      <Card flush>
                        {acuity.map((row, index) => (
                          <Line
                            key={row.key}
                            first={index === 0}
                            label={t(`exams.form.acuity.${row.key}`)}
                            value={row.value}
                          />
                        ))}
                      </Card>
                    </Section>
                  ) : null}
                  {keratometry.length || exam.iopRight !== null || exam.iopLeft !== null ? (
                    <Section title={t('exams.detail.measurements')}>
                      <Card flush>
                        {keratometry.map((row, index) => (
                          <Line
                            key={row.eye}
                            first={index === 0}
                            label={t('exams.detail.keratometry', {
                              eye: t(`exams.rx.eyes.${row.eye}`),
                            })}
                            value={`${row.k1 ?? '—'} / ${row.k2 ?? '—'}${
                              row.axis !== null && row.axis !== undefined ? ` × ${row.axis}°` : ''
                            }`}
                          />
                        ))}
                        {exam.iopRight !== null || exam.iopLeft !== null ? (
                          <Line
                            first={keratometry.length === 0}
                            label={t('exams.detail.iop')}
                            value={`OD ${exam.iopRight ?? '—'} · OI ${exam.iopLeft ?? '—'} mmHg`}
                          />
                        ) : null}
                      </Card>
                    </Section>
                  ) : null}
                  {lensEyes.length ? (
                    <Section title={t('exams.detail.contactLens')}>
                      <Card flush>
                        {lensEyes.map(({ eye, data }, index) => (
                          <View key={eye} style={[styles.lensRow, index > 0 && styles.divider]}>
                            <AppText variant="overline" style={styles.muted}>
                              {t(`exams.rx.eyeNames.${eye}`)}
                            </AppText>
                            <AppText weight="semibold" style={styles.tabular}>
                              {[
                                data.brand,
                                data.power !== null
                                  ? `${t('exams.detail.lens.power')} ${data.power}`
                                  : null,
                                data.cylinder
                                  ? `${t('exams.detail.lens.cylinder')} ${data.cylinder}`
                                  : null,
                                data.axis !== null && data.axis !== undefined
                                  ? `${t('exams.detail.lens.axis')} ${data.axis}°`
                                  : null,
                                data.add ? `ADD ${data.add}` : null,
                                data.baseCurve
                                  ? `${t('exams.detail.lens.baseCurve')} ${data.baseCurve}`
                                  : null,
                                data.diameter
                                  ? `${t('exams.detail.lens.diameter')} ${data.diameter}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </AppText>
                          </View>
                        ))}
                        {lens?.replacement ? (
                          <Line
                            first={false}
                            label={t('exams.form.lens.replacement')}
                            value={t(`exams.replacement.${lens.replacement}`)}
                          />
                        ) : null}
                        {lens?.notes ? (
                          <View style={[styles.lensRow, styles.divider]}>
                            <AppText style={styles.muted}>{lens.notes}</AppText>
                          </View>
                        ) : null}
                      </Card>
                    </Section>
                  ) : null}
                  <Section title={t('exams.detail.assessment')}>
                    <View style={styles.gap}>
                      {exam.diagnosis ? (
                        <Labeled label={t('exams.form.diagnosis')} value={exam.diagnosis} />
                      ) : null}
                      {exam.recommendation ? (
                        <Labeled
                          label={t('exams.form.recommendation')}
                          value={exam.recommendation}
                        />
                      ) : null}
                      <Labeled
                        label={t('exams.form.nextExam')}
                        value={
                          exam.nextExamOn
                            ? calendarDate(exam.nextExamOn)
                            : t('exams.detail.noNextExam')
                        }
                      />
                      {exam.notes ? (
                        <Labeled label={t('exams.form.notes')} value={exam.notes} muted />
                      ) : null}
                      {!exam.diagnosis && !exam.recommendation && !exam.notes ? (
                        <AppText style={styles.muted}>{t('exams.detail.noAssessment')}</AppText>
                      ) : null}
                    </View>
                  </Section>
                </>
              ) : print ? (
                <View style={styles.gap}>
                  <AppText style={styles.muted}>{t('exams.detail.rxHint')}</AppText>
                  <ExamPrintPreview print={print} stateName={stateName} />
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}

function Section({
  title,
  big = false,
  children,
}: {
  title: string;
  big?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.gap}>
      <AppText variant={big ? 'h2' : 'h3'} accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Line({ label, value, first }: { label: string; value: string; first: boolean }) {
  return (
    <View style={[styles.line, !first && styles.divider]}>
      <AppText style={styles.muted}>{label}</AppText>
      <AppText weight="semibold" style={[styles.value, styles.tabular]}>
        {value}
      </AppText>
    </View>
  );
}

function Labeled({
  label,
  value,
  muted = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <View>
      <AppText variant="overline" style={styles.muted}>
        {label}
      </AppText>
      <AppText style={muted ? styles.muted : undefined}>{value}</AppText>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 48, gap: 20 },
    gap: { gap: 12 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    muted: { color: colors.muted },
    tabular: { fontVariant: ['tabular-nums'] },
    divider: { borderTopWidth: 1, borderTopColor: colors.border },
    skeletonHead: { height: 48 },
    skeletonCard: { height: 140, borderRadius: radius.lg },
    line: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 16,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    value: { flexShrink: 1, textAlign: 'right' },
    lensRow: { gap: 4, paddingHorizontal: 16, paddingVertical: 12 },
  })
);
