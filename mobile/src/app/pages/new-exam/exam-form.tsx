import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../../core/i18n/i18n';
import { Exam, Patient, Prescription } from '../../core/models/clinic';
import { StaffOption } from '../../core/models/models';
import { api } from '../../core/services/api';
import { useAuth } from '../../core/services/auth';
import { clinicApi } from '../../core/services/clinic-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { deviceToday } from '../../core/utils/calendar';
import { canEditExams, defaultNextExam, isOptometrist } from '../../core/utils/clinic';
import { apiErrorMessage } from '../../core/utils/format';
import {
  emptyPrescription,
  normalizePrescription,
  prescriptionHasData,
  prescriptionProblems,
} from '../../core/utils/prescription';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { Checkbox } from '../../shared/components/checkbox/checkbox';
import { ClinicBranchPicker } from '../../shared/components/clinic-branch-picker/clinic-branch-picker';
import { ClinicDayPicker } from '../../shared/components/clinic-day-picker/clinic-day-picker';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { ExamNumberField } from '../../shared/components/exam-number-field/exam-number-field';
import { ExamRxInput } from '../../shared/components/exam-rx-input/exam-rx-input';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';
import {
  emptyExamForm,
  examFormFrom,
  ExamFormState,
  examPayload,
  REPLACEMENTS,
} from './exam-form-state';

type Props = { mode: 'new'; patientId: number } | { mode: 'edit'; examId: number };

/** Captura y edición del examen de la vista. Solo optometrista y dueño. */
export function ExamForm(props: Props) {
  const toasts = useToasts();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const editing = props.mode === 'edit';
  const today = deviceToday();
  const allowed = canEditExams(user?.role);
  const isOwner = user?.role === 'owner';

  const [patient, setPatient] = useState<Patient | null>(null);
  const [lastExam, setLastExam] = useState<Exam | null>(null);
  const [optometrists, setOptometrists] = useState<StaffOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [prescription, setPrescription] = useState<Prescription>(emptyPrescription());
  const [previous, setPrevious] = useState<Prescription>(emptyPrescription());
  const [showPrevious, setShowPrevious] = useState(false);
  const [showKeratometry, setShowKeratometry] = useState(false);
  const [showLens, setShowLens] = useState(false);
  const [noNextExam, setNoNextExam] = useState(false);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [form, setForm] = useState<ExamFormState>(emptyExamForm());
  const [nextExamOn, setNextExamOn] = useState(defaultNextExam(today));
  const [optometristId, setOptometristId] = useState<number | null>(null);

  const key = props.mode === 'edit' ? props.examId : props.patientId;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      let savedOptometrist: number | null = null;
      if (props.mode === 'edit') {
        const exam = await clinicApi.exam(props.examId);
        setPatient(await clinicApi.patient(exam.patientId));
        setForm(examFormFrom(exam));
        setPrescription(normalizePrescription(exam.prescription));
        if (exam.previousPrescription) {
          setPrevious(normalizePrescription(exam.previousPrescription));
          setShowPrevious(true);
        }
        setShowKeratometry(!!exam.keratometry);
        setShowLens(!!exam.contactLens);
        setNoNextExam(exam.nextExamOn === null);
        setNextExamOn(exam.nextExamOn ?? defaultNextExam(today));
        savedOptometrist = exam.optometrist.id;
      } else {
        const [person, exams] = await Promise.all([
          clinicApi.patient(props.patientId),
          clinicApi.patientExams(props.patientId),
        ]);
        setPatient(person);
        setLastExam(exams[0] ?? null);
        setBranchId(person.branchId);
      }
      if (isOwner) {
        const staff = await api.staffOptions();
        setOptometrists(staff.filter(isOptometrist));
        setOptometristId(savedOptometrist ?? user?.id ?? null);
      }
    } catch (reason) {
      setLoadError(apiErrorMessage(reason));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, props.mode, isOwner]);

  useEffect(() => {
    load();
  }, [load]);

  const set = <K extends keyof ExamFormState>(field: K, value: ExamFormState[K]) =>
    setForm((current) => ({ ...current, [field]: value }));
  const setAcuity = (field: keyof ExamFormState['acuity'], value: string) =>
    setForm((current) => ({ ...current, acuity: { ...current.acuity, [field]: value } }));
  const setK = (field: keyof ExamFormState['keratometry'], value: number | null) =>
    setForm((current) => ({ ...current, keratometry: { ...current.keratometry, [field]: value } }));
  const setLens = (
    eye: 'od' | 'os',
    field: keyof ExamFormState['lens']['od'],
    value: string | number | null
  ) =>
    setForm((current) => ({
      ...current,
      lens: { ...current.lens, [eye]: { ...current.lens[eye], [field]: value } },
    }));

  const bringLast = () => {
    if (!lastExam) return;
    setPrevious(normalizePrescription(lastExam.prescription));
    setShowPrevious(true);
  };

  const save = async () => {
    if (saving) return;
    setError('');
    if (!prescriptionHasData(prescription)) {
      setError(t('exams.form.errors.empty'));
      return;
    }
    if (Object.keys(prescriptionProblems(prescription)).length) {
      setError(t('exams.form.errors.invalid'));
      return;
    }
    setSaving(true);
    try {
      const payload = examPayload({
        form,
        prescription,
        previous,
        showPrevious,
        showKeratometry,
        showLens,
        noNextExam,
        nextExamOn,
      });
      if (isOwner && optometristId !== null) payload.optometristId = optometristId;
      let saved: Exam;
      if (props.mode === 'edit') {
        saved = await clinicApi.updateExam(props.examId, payload);
      } else {
        payload.patientId = props.patientId;
        if (branchId !== null) payload.branchId = branchId;
        saved = await clinicApi.createExam(payload);
      }
      toasts.success(t(editing ? 'exams.form.updated' : 'exams.form.created'));
      navigation.replace('Exam', { id: saved.id });
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader
          title={t(editing ? 'exams.form.editTitle' : 'exams.form.newTitle')}
          subtitle={patient?.fullName}
        />
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <ErrorNote message={loadError} />
            {loading ? (
              <View style={styles.gap}>
                <Skeleton style={styles.skeleton} />
                <Skeleton style={styles.skeleton} />
              </View>
            ) : !allowed ? (
              <Card style={styles.gap}>
                <AppText variant="h3">{t('exams.form.noAccess.title')}</AppText>
                <AppText style={styles.muted}>{t('exams.form.noAccess.body')}</AppText>
              </Card>
            ) : patient ? (
              <>
                <Section title={t('exams.form.sections.reason')}>
                  <TextField
                    label={t('exams.form.reason')}
                    placeholder={t('exams.form.reasonPlaceholder')}
                    maxLength={300}
                    value={form.reason}
                    onChangeText={(value) => set('reason', value)}
                  />
                  {editing ? null : <ClinicBranchPicker value={branchId} onChange={setBranchId} />}
                  {isOwner && optometrists.length > 1 ? (
                    <Select
                      label={t('exams.form.optometrist')}
                      value={optometristId}
                      options={optometrists.map((member) => ({
                        value: member.id,
                        label: member.name,
                      }))}
                      onChange={setOptometristId}
                    />
                  ) : null}
                </Section>

                <Section
                  title={t('exams.form.sections.previous')}
                  action={
                    showPrevious ? null : (
                      <View style={styles.row}>
                        {lastExam ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            label={t('exams.form.previousFromLast')}
                            onPress={bringLast}
                          />
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          label={t('exams.form.previousAdd')}
                          onPress={() => setShowPrevious(true)}
                        />
                      </View>
                    )
                  }
                >
                  {showPrevious ? (
                    <ExamRxInput
                      value={previous}
                      onChange={setPrevious}
                      compact
                      showMeasures={false}
                    />
                  ) : (
                    <AppText variant="small" style={styles.muted}>
                      {t('exams.form.previousHint')}
                    </AppText>
                  )}
                </Section>

                <Section title={t('exams.form.sections.acuity')}>
                  <View style={styles.pair}>
                    <TextField
                      containerStyle={styles.half}
                      label={t('exams.form.acuity.odUncorrected')}
                      placeholder="20/20"
                      maxLength={20}
                      autoCapitalize="none"
                      value={form.acuity.odUncorrected}
                      onChangeText={(value) => setAcuity('odUncorrected', value)}
                    />
                    <TextField
                      containerStyle={styles.half}
                      label={t('exams.form.acuity.odCorrected')}
                      placeholder="20/20"
                      maxLength={20}
                      autoCapitalize="none"
                      value={form.acuity.odCorrected}
                      onChangeText={(value) => setAcuity('odCorrected', value)}
                    />
                  </View>
                  <View style={styles.pair}>
                    <TextField
                      containerStyle={styles.half}
                      label={t('exams.form.acuity.osUncorrected')}
                      placeholder="20/20"
                      maxLength={20}
                      autoCapitalize="none"
                      value={form.acuity.osUncorrected}
                      onChangeText={(value) => setAcuity('osUncorrected', value)}
                    />
                    <TextField
                      containerStyle={styles.half}
                      label={t('exams.form.acuity.osCorrected')}
                      placeholder="20/20"
                      maxLength={20}
                      autoCapitalize="none"
                      value={form.acuity.osCorrected}
                      onChangeText={(value) => setAcuity('osCorrected', value)}
                    />
                  </View>
                  <View style={styles.pair}>
                    <TextField
                      containerStyle={styles.half}
                      label={t('exams.form.acuity.bothCorrected')}
                      placeholder="20/20"
                      maxLength={20}
                      autoCapitalize="none"
                      value={form.acuity.bothCorrected}
                      onChangeText={(value) => setAcuity('bothCorrected', value)}
                    />
                    <TextField
                      containerStyle={styles.half}
                      label={t('exams.form.acuity.near')}
                      placeholder="J1"
                      maxLength={20}
                      autoCapitalize="characters"
                      value={form.acuity.near}
                      onChangeText={(value) => setAcuity('near', value)}
                    />
                  </View>
                </Section>

                <Section
                  title={t('exams.form.sections.final')}
                  highlight
                  action={
                    lastExam && !editing ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        label={t('exams.form.finalFromLast')}
                        onPress={() =>
                          setPrescription(normalizePrescription(lastExam.prescription))
                        }
                      />
                    ) : null
                  }
                >
                  <ExamRxInput value={prescription} onChange={setPrescription} />
                </Section>

                <Section
                  title={t('exams.form.sections.keratometry')}
                  action={
                    showKeratometry ? null : (
                      <Button
                        size="sm"
                        variant="ghost"
                        label={t('exams.form.keratometryAdd')}
                        onPress={() => setShowKeratometry(true)}
                      />
                    )
                  }
                >
                  {showKeratometry
                    ? (['od', 'os'] as const).map((eye) => (
                        <View key={eye} style={styles.pair}>
                          <ExamNumberField
                            containerStyle={styles.third}
                            label={`K1 ${t(`exams.rx.eyes.${eye}`)}`}
                            value={form.keratometry[`${eye}K1`]}
                            onChange={(value) => setK(`${eye}K1`, value)}
                          />
                          <ExamNumberField
                            containerStyle={styles.third}
                            label={`K2 ${t(`exams.rx.eyes.${eye}`)}`}
                            value={form.keratometry[`${eye}K2`]}
                            onChange={(value) => setK(`${eye}K2`, value)}
                          />
                          <ExamNumberField
                            containerStyle={styles.third}
                            integer
                            label={t('exams.form.keratometryAxis', {
                              eye: t(`exams.rx.eyes.${eye}`),
                            })}
                            value={form.keratometry[`${eye}Axis`]}
                            onChange={(value) => setK(`${eye}Axis`, value)}
                          />
                        </View>
                      ))
                    : null}
                </Section>

                <Section title={t('exams.form.sections.iop')}>
                  <View style={styles.pair}>
                    <ExamNumberField
                      containerStyle={styles.half}
                      label={t('exams.form.iopRight')}
                      suffix="mmHg"
                      value={form.iopRight}
                      onChange={(value) => set('iopRight', value)}
                    />
                    <ExamNumberField
                      containerStyle={styles.half}
                      label={t('exams.form.iopLeft')}
                      suffix="mmHg"
                      value={form.iopLeft}
                      onChange={(value) => set('iopLeft', value)}
                    />
                  </View>
                </Section>

                <Section
                  title={t('exams.form.sections.contactLens')}
                  action={
                    showLens ? null : (
                      <Button
                        size="sm"
                        variant="ghost"
                        label={t('exams.form.contactLensAdd')}
                        onPress={() => setShowLens(true)}
                      />
                    )
                  }
                >
                  {showLens ? (
                    <>
                      {(['od', 'os'] as const).map((eye) => (
                        <View key={eye} style={styles.gap}>
                          <AppText variant="overline" style={styles.muted}>
                            {t(`exams.rx.eyeNames.${eye}`)}
                          </AppText>
                          <TextField
                            label={t('exams.form.lens.brand')}
                            maxLength={80}
                            value={form.lens[eye].brand}
                            onChangeText={(value) => setLens(eye, 'brand', value)}
                          />
                          <View style={styles.pair}>
                            <ExamNumberField
                              containerStyle={styles.half}
                              signed
                              label={t('exams.form.lens.power')}
                              value={form.lens[eye].power}
                              onChange={(value) => setLens(eye, 'power', value)}
                            />
                            <ExamNumberField
                              containerStyle={styles.half}
                              signed
                              label={t('exams.form.lens.cylinder')}
                              value={form.lens[eye].cylinder}
                              onChange={(value) => setLens(eye, 'cylinder', value)}
                            />
                          </View>
                          <View style={styles.pair}>
                            <ExamNumberField
                              containerStyle={styles.half}
                              integer
                              label={t('exams.form.lens.axis')}
                              value={form.lens[eye].axis}
                              onChange={(value) => setLens(eye, 'axis', value)}
                            />
                            <ExamNumberField
                              containerStyle={styles.half}
                              label={t('exams.form.lens.add')}
                              value={form.lens[eye].add}
                              onChange={(value) => setLens(eye, 'add', value)}
                            />
                          </View>
                          <View style={styles.pair}>
                            <ExamNumberField
                              containerStyle={styles.half}
                              label={t('exams.form.lens.baseCurve')}
                              value={form.lens[eye].baseCurve}
                              onChange={(value) => setLens(eye, 'baseCurve', value)}
                            />
                            <ExamNumberField
                              containerStyle={styles.half}
                              label={t('exams.form.lens.diameter')}
                              value={form.lens[eye].diameter}
                              onChange={(value) => setLens(eye, 'diameter', value)}
                            />
                          </View>
                        </View>
                      ))}
                      <Select
                        label={t('exams.form.lens.replacement')}
                        value={form.lens.replacement}
                        options={[
                          { value: '', label: t('exams.form.lens.replacementNone') },
                          ...REPLACEMENTS.map((option) => ({
                            value: option,
                            label: t(`exams.replacement.${option}`),
                          })),
                        ]}
                        onChange={(value) =>
                          setForm((current) => ({
                            ...current,
                            lens: { ...current.lens, replacement: value },
                          }))
                        }
                      />
                      <TextField
                        label={t('exams.form.lens.notes')}
                        multiline
                        maxLength={1000}
                        value={form.lens.notes}
                        onChangeText={(value) =>
                          setForm((current) => ({
                            ...current,
                            lens: { ...current.lens, notes: value },
                          }))
                        }
                      />
                    </>
                  ) : null}
                </Section>

                <Section title={t('exams.form.sections.assessment')}>
                  <TextField
                    label={t('exams.form.diagnosis')}
                    multiline
                    maxLength={1000}
                    value={form.diagnosis}
                    onChangeText={(value) => set('diagnosis', value)}
                  />
                  <TextField
                    label={t('exams.form.recommendation')}
                    hint={`(${t('exams.form.recommendationHint')})`}
                    multiline
                    maxLength={1000}
                    value={form.recommendation}
                    onChangeText={(value) => set('recommendation', value)}
                  />
                  {noNextExam ? null : (
                    <ClinicDayPicker
                      label={t('exams.form.nextExam')}
                      value={nextExamOn}
                      today={today}
                      onChange={setNextExamOn}
                    />
                  )}
                  <Checkbox
                    label={t('exams.form.noNextExam')}
                    checked={noNextExam}
                    onChange={setNoNextExam}
                  />
                  <TextField
                    label={t('exams.form.notes')}
                    multiline
                    maxLength={2000}
                    value={form.notes}
                    onChangeText={(value) => set('notes', value)}
                  />
                </Section>

                <ErrorNote message={error} />
                <View style={styles.gap}>
                  <Button
                    label={
                      saving
                        ? t('common.saving')
                        : t(editing ? 'exams.form.saveChanges' : 'exams.form.save')
                    }
                    disabled={saving}
                    onPress={save}
                  />
                  <Button
                    variant="ghost"
                    label={t('common.cancel')}
                    onPress={() => navigation.goBack()}
                  />
                </View>
              </>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Screen>
  );
}

function Section({
  title,
  action,
  highlight = false,
  children,
}: {
  title: string;
  action?: ReactNode;
  highlight?: boolean;
  children: ReactNode;
}) {
  return (
    <Card style={[styles.section, highlight && styles.highlight]}>
      <View style={styles.sectionHead}>
        <AppText variant={highlight ? 'h2' : 'h3'} accessibilityRole="header" style={styles.flex}>
          {title}
        </AppText>
        {action}
      </View>
      {children}
    </Card>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 48, gap: 16 },
    gap: { gap: 12 },
    flex: { flex: 1 },
    muted: { color: colors.muted },
    row: { flexDirection: 'row', flexWrap: 'wrap' },
    skeleton: { height: 160, borderRadius: radius.lg },
    section: { gap: 14 },
    highlight: { borderColor: colors.brand },
    sectionHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    pair: { flexDirection: 'row', gap: 12 },
    half: { flex: 1 },
    third: { flex: 1 },
  })
);
