import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../core/i18n/use-t';
import { AppointmentPayload, AppointmentType, Day, Patient } from '../../core/models/clinic';
import { Branch, StaffOption } from '../../core/models/models';
import { api } from '../../core/services/api';
import { clinicApi } from '../../core/services/clinic-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { deviceToday } from '../../core/utils/calendar';
import { isOptometrist, todayIn } from '../../core/utils/clinic';
import { apiErrorCode, apiErrorMessage } from '../../core/utils/format';
import { formatPhone, normalizePhone } from '../../core/utils/mexico';
import { AppText } from '../../shared/components/app-text/app-text';
import { Avatar } from '../../shared/components/avatar/avatar';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { Checkbox } from '../../shared/components/checkbox/checkbox';
import { ClinicBranchPicker } from '../../shared/components/clinic-branch-picker/clinic-branch-picker';
import { ClinicSlotPicker } from '../../shared/components/clinic-slot-picker/clinic-slot-picker';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { PatientSearch } from '../../shared/components/patient-search/patient-search';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';

const TYPES: AppointmentType[] = ['exam', 'pickup', 'adjustment', 'contact_lens', 'other'];
const DURATIONS = [15, 30, 45, 60, 90];
const ANY_OPTOMETRIST = 0;

/** Nueva cita: paciente (o alguien que aún no lo es), optometrista, tipo y horario libre. */
export function NewAppointmentPage() {
  const t = useT();
  const toasts = useToasts();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<NativeStackScreenProps<RootStackParamList, 'NewAppointment'>['route']>();
  const patientId = route.params?.patientId;
  const requestedDate = route.params?.date;

  const [patient, setPatient] = useState<Patient | null>(null);
  const [guest, setGuest] = useState(false);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [optometristId, setOptometristId] = useState(ANY_OPTOMETRIST);
  const [duration, setDuration] = useState(30);
  const [day, setDay] = useState<Day>(requestedDate ?? deviceToday());
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [type, setType] = useState<AppointmentType>('exam');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [slotTaken, setSlotTaken] = useState(false);

  useEffect(() => {
    api
      .staffOptions()
      .then(setStaff)
      .catch(() => setStaff([]));
  }, []);

  useEffect(() => {
    if (!patientId) return;
    clinicApi
      .patient(patientId)
      .then(setPatient)
      .catch((reason: unknown) => setError(apiErrorMessage(reason)));
  }, [patientId]);

  const timezone = branches.find((branch) => branch.id === branchId)?.timezone;
  const today = timezone ? todayIn(timezone) : deviceToday();
  const optometrists = staff.filter(isOptometrist);

  const validate = (): string => {
    if (guest) {
      if (!customerName.trim()) return t('agenda.new.errors.name');
      if (!normalizePhone(customerPhone)) return t('agenda.new.errors.phone');
    } else if (!patient) {
      return t('agenda.new.errors.patient');
    }
    return startsAt ? '' : t('agenda.new.errors.time');
  };

  const save = async (force = false) => {
    if (saving) return;
    const problem = validate();
    setError(problem);
    setSlotTaken(false);
    if (problem) return;
    setSaving(true);
    const payload: AppointmentPayload = {
      startsAt: startsAt ?? '',
      branchId: branchId ?? undefined,
      optometristId: optometristId || undefined,
      durationMinutes: duration,
      type,
      notes: notes.trim() || undefined,
      force: force || undefined,
    };
    if (patient) payload.patientId = patient.id;
    else {
      payload.customerName = customerName.trim();
      payload.customerPhone = normalizePhone(customerPhone) ?? undefined;
    }
    try {
      await clinicApi.createAppointment(payload);
      toasts.success(t('agenda.new.saved'));
      navigation.navigate('Agenda', { date: day });
    } catch (reason) {
      if (apiErrorCode(reason) === 'SLOT_TAKEN') setSlotTaken(true);
      else setError(apiErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('agenda.newAppointment')} subtitle={t('agenda.new.lead')} />
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.section}>
              <AppText variant="h3" accessibilityRole="header">
                {t('agenda.new.who')}
              </AppText>
              {guest ? (
                <>
                  <TextField
                    label={t('agenda.new.customerName')}
                    maxLength={120}
                    autoCapitalize="words"
                    value={customerName}
                    onChangeText={setCustomerName}
                  />
                  <TextField
                    label={t('agenda.new.customerPhone')}
                    keyboardType="phone-pad"
                    maxLength={20}
                    value={customerPhone}
                    onChangeText={setCustomerPhone}
                  />
                </>
              ) : patient ? (
                <Card style={styles.chosen}>
                  <Avatar name={patient.fullName} size={40} colorKey={patient.id} />
                  <View style={styles.flex}>
                    <AppText weight="semibold" numberOfLines={1}>
                      {patient.fullName}
                    </AppText>
                    <AppText variant="small" style={styles.muted}>
                      {patient.phone ? formatPhone(patient.phone) : t('patients.noPhone')}
                    </AppText>
                  </View>
                  <Button
                    size="sm"
                    variant="ghost"
                    label={t('agenda.new.change')}
                    onPress={() => setPatient(null)}
                  />
                </Card>
              ) : (
                <PatientSearch label={t('agenda.new.searchPatient')} onPicked={setPatient} />
              )}
              <Checkbox
                label={t('agenda.new.notPatient')}
                checked={guest}
                onChange={(value) => {
                  setGuest(value);
                  setPatient(null);
                }}
              />
            </View>

            <View style={styles.section}>
              <AppText variant="h3" accessibilityRole="header">
                {t('agenda.new.details')}
              </AppText>
              <ClinicBranchPicker
                value={branchId}
                onChange={(id) => {
                  setBranchId(id);
                  setStartsAt(null);
                }}
                onLoaded={setBranches}
              />
              <Select
                label={t('agenda.optometrist')}
                value={optometristId}
                options={[
                  { value: ANY_OPTOMETRIST, label: t('agenda.anyOptometrist') },
                  ...optometrists.map((member) => ({ value: member.id, label: member.name })),
                ]}
                onChange={(value) => {
                  setOptometristId(value);
                  setStartsAt(null);
                }}
              />
              <Select
                label={t('agenda.new.type')}
                value={type}
                options={TYPES.map((option) => ({
                  value: option,
                  label: t(`agenda.types.${option}`),
                }))}
                onChange={setType}
              />
              <Select
                label={t('agenda.new.duration')}
                value={duration}
                options={DURATIONS.map((minutes) => ({
                  value: minutes,
                  label: t('agenda.new.minutes', { minutes }),
                }))}
                onChange={(value) => {
                  setDuration(value);
                  setStartsAt(null);
                }}
              />
              <TextField
                label={t('common.notes')}
                hint={`(${t('common.optional')})`}
                placeholder={t('agenda.new.notesPlaceholder')}
                multiline
                maxLength={500}
                value={notes}
                onChangeText={setNotes}
              />
            </View>

            <View style={styles.section}>
              <AppText variant="h3" accessibilityRole="header">
                {t('agenda.new.when')}
              </AppText>
              <ClinicSlotPicker
                branchId={branchId}
                optometristId={optometristId || null}
                durationMinutes={duration}
                date={day}
                onDateChange={setDay}
                startsAt={startsAt}
                onStartsAtChange={setStartsAt}
                today={today}
              />
            </View>

            {slotTaken ? (
              <View style={styles.warning} accessibilityRole="alert">
                <AppText weight="semibold">{t('agenda.slotTaken.title')}</AppText>
                <AppText>{t('agenda.slotTaken.body')}</AppText>
                <Button
                  size="sm"
                  variant="secondary"
                  label={t('agenda.slotTaken.force')}
                  disabled={saving}
                  onPress={() => save(true)}
                />
              </View>
            ) : null}
            <ErrorNote message={error} />
            <View style={styles.section}>
              <Button
                label={saving ? t('common.saving') : t('agenda.new.save')}
                disabled={saving}
                onPress={() => save()}
              />
              <Button
                variant="ghost"
                label={t('common.cancel')}
                onPress={() => navigation.goBack()}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 48, gap: 28 },
    section: { gap: 14 },
    flex: { flex: 1 },
    muted: { color: colors.muted },
    chosen: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    warning: { gap: 8, borderRadius: radius.md, backgroundColor: colors.warningSoft, padding: 14 },
  })
);
