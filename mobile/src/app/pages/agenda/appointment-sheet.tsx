import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useT } from '../../core/i18n/use-t';
import { Appointment, AppointmentStatus, Day, ReminderResult } from '../../core/models/clinic';
import { clinicApi } from '../../core/services/clinic-api';
import { RootStackParamList } from '../../core/services/navigation';
import { useToasts } from '../../core/services/toast';
import { weekdayDayMonth } from '../../core/utils/calendar';
import { dayIn, isOpenAppointment, nextStatuses, appointmentName } from '../../core/utils/clinic';
import { clockTime, minutesBetween } from '../../core/utils/dates';
import { apiErrorCode, apiErrorMessage } from '../../core/utils/format';
import { formatPhone } from '../../core/utils/mexico';
import { AppText } from '../../shared/components/app-text/app-text';
import { Button } from '../../shared/components/button/button';
import { ClinicSlotPicker } from '../../shared/components/clinic-slot-picker/clinic-slot-picker';
import { ClinicStatusBadge } from '../../shared/components/clinic-status-badge/clinic-status-badge';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Modal } from '../../shared/components/modal/modal';
import { colors, radius, themed } from '../../shared/theme';

type Mode = 'view' | 'reschedule' | 'cancel';

interface Props {
  appointment: Appointment | null;
  timezone: string;
  today: Day;
  canExam: boolean;
  onClose: () => void;
  onChanged: (appointment: Appointment) => void;
  onReload: () => void;
}

/** Acciones de una cita: cambiar de estado, reagendar, recordar por WhatsApp y cancelar. */
export function AppointmentSheet({
  appointment,
  timezone,
  today,
  canExam,
  onClose,
  onChanged,
  onReload,
}: Props) {
  const t = useT();
  const toasts = useToasts();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [mode, setMode] = useState<Mode>('view');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reminder, setReminder] = useState<ReminderResult | null>(null);
  const [slotTaken, setSlotTaken] = useState(false);
  const [newDate, setNewDate] = useState<Day>('');
  const [newStart, setNewStart] = useState<string | null>(null);
  const id = appointment?.id;

  useEffect(() => {
    setMode('view');
    setError('');
    setReminder(null);
    setSlotTaken(false);
  }, [id]);

  const range = (item: Appointment) =>
    `${clockTime(item.startsAt, timezone)} – ${clockTime(item.endsAt, timezone)}`;
  const phoneOf = (item: Appointment) => item.patient?.phone ?? item.customerPhone;

  const setStatus = async (item: Appointment, status: AppointmentStatus) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      onChanged(await clinicApi.setAppointmentStatus(item.id, status));
      toasts.success(t(`agenda.statusDone.${status}`));
      if (status === 'cancelled' || status === 'done') setMode('view');
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const startReschedule = (item: Appointment) => {
    setNewDate(dayIn(item.startsAt, timezone));
    setNewStart(null);
    setSlotTaken(false);
    setError('');
    setMode('reschedule');
  };

  const reschedule = async (item: Appointment, force = false) => {
    if (!newStart || busy) return;
    setBusy(true);
    setError('');
    setSlotTaken(false);
    try {
      onChanged(
        await clinicApi.updateAppointment(item.id, {
          startsAt: newStart,
          force: force || undefined,
        })
      );
      toasts.success(t('agenda.reschedule.done'));
      setMode('view');
      onReload();
    } catch (reason) {
      if (apiErrorCode(reason) === 'SLOT_TAKEN') setSlotTaken(true);
      else setError(apiErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const remind = async (item: Appointment) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await clinicApi.remindAppointment(item.id);
      setReminder(result);
      onChanged({ ...item, reminderSentAt: result.reminderSentAt ?? item.reminderSentAt });
      if (result.sent) toasts.success(t('agenda.remind.sent'));
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const leaveTo = (open: () => void) => {
    onClose();
    open();
  };

  const item = appointment;

  return (
    <Modal open={item !== null} title={item ? appointmentName(item) : ''} onClose={onClose}>
      {item ? (
        <View style={styles.box}>
          <AppText style={styles.muted}>
            {weekdayDayMonth(dayIn(item.startsAt, timezone))} · {range(item)}
          </AppText>

          {mode === 'view' ? (
            <>
              <ClinicStatusBadge status={item.status} />
              <View style={styles.lines}>
                <Line label={t('agenda.detail.type')} value={t(`agenda.types.${item.type}`)} />
                <Line
                  label={t('agenda.optometrist')}
                  value={item.optometrist?.name ?? t('agenda.anyOptometrist')}
                />
                {phoneOf(item) ? (
                  <Line label={t('common.phone')} value={formatPhone(phoneOf(item))} />
                ) : null}
                <Line
                  label={t('agenda.detail.reminder')}
                  value={
                    item.reminderSentAt
                      ? t('agenda.detail.reminderSent')
                      : t('agenda.detail.reminderNone')
                  }
                />
              </View>
              {item.notes ? <AppText style={styles.muted}>{item.notes}</AppText> : null}
              {reminder ? (
                <View style={styles.note} accessibilityRole="alert">
                  <AppText>
                    {reminder.sent ? t('agenda.remind.sent') : t('agenda.remind.manual')}
                  </AppText>
                  {reminder.whatsappLink ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      label={t('agenda.remind.open')}
                      onPress={() =>
                        Linking.openURL(reminder.whatsappLink ?? '').catch(() => undefined)
                      }
                    />
                  ) : null}
                </View>
              ) : null}
              <ErrorNote message={error} />
              <View style={styles.actions}>
                {nextStatuses(item.status)
                  .filter((status) => status !== 'cancelled')
                  .map((status, index) => (
                    <Button
                      key={status}
                      size="sm"
                      variant={index === 0 ? 'primary' : 'secondary'}
                      label={t(`agenda.statusAction.${status}`)}
                      disabled={busy}
                      onPress={() => setStatus(item, status)}
                    />
                  ))}
                {isOpenAppointment(item.status) ? (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      label={t('agenda.reschedule.button')}
                      onPress={() => startReschedule(item)}
                    />
                    {phoneOf(item) ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon="chat-bubble-left-right"
                        label={t('agenda.remind.button')}
                        disabled={busy}
                        onPress={() => remind(item)}
                      />
                    ) : null}
                  </>
                ) : null}
              </View>
              <View style={styles.footer}>
                {item.patient ? (
                  <View style={styles.actions}>
                    <Button
                      size="sm"
                      variant="ghost"
                      label={t('agenda.detail.openPatient')}
                      onPress={() =>
                        leaveTo(() => navigation.navigate('Patient', { id: item.patient?.id ?? 0 }))
                      }
                    />
                    {item.type === 'exam' && canExam ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        label={t('agenda.detail.startExam')}
                        onPress={() =>
                          leaveTo(() =>
                            navigation.navigate('NewExam', { patientId: item.patient?.id ?? 0 })
                          )
                        }
                      />
                    ) : null}
                  </View>
                ) : null}
                {nextStatuses(item.status).includes('cancelled') ? (
                  <Button
                    size="sm"
                    variant="danger"
                    label={t('agenda.cancel.button')}
                    onPress={() => setMode('cancel')}
                  />
                ) : null}
              </View>
            </>
          ) : null}

          {mode === 'reschedule' ? (
            <>
              <ClinicSlotPicker
                branchId={item.branchId}
                optometristId={item.optometrist?.id ?? null}
                durationMinutes={minutesBetween(item.startsAt, item.endsAt)}
                date={newDate}
                onDateChange={setNewDate}
                startsAt={newStart}
                onStartsAtChange={setNewStart}
                today={today}
              />
              {slotTaken ? (
                <View style={styles.warning} accessibilityRole="alert">
                  <AppText weight="semibold">{t('agenda.slotTaken.title')}</AppText>
                  <AppText>{t('agenda.slotTaken.moveBody')}</AppText>
                  <Button
                    size="sm"
                    variant="secondary"
                    label={t('agenda.slotTaken.moveAnyway')}
                    disabled={busy}
                    onPress={() => reschedule(item, true)}
                  />
                </View>
              ) : null}
              <ErrorNote message={error} />
              <Button
                label={t('agenda.reschedule.save')}
                disabled={!newStart || busy}
                onPress={() => reschedule(item)}
              />
              <Button variant="ghost" label={t('common.cancel')} onPress={() => setMode('view')} />
            </>
          ) : null}

          {mode === 'cancel' ? (
            <>
              <AppText variant="h3">{t('agenda.cancel.title')}</AppText>
              <AppText style={styles.muted}>{t('agenda.cancel.body')}</AppText>
              <ErrorNote message={error} />
              <Button
                variant="danger"
                label={t('agenda.cancel.confirm')}
                disabled={busy}
                onPress={() => setStatus(item, 'cancelled')}
              />
              <Button
                variant="ghost"
                label={t('agenda.cancel.keep')}
                onPress={() => setMode('view')}
              />
            </>
          ) : null}
        </View>
      ) : null}
    </Modal>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <AppText style={styles.muted}>{label}</AppText>
      <AppText weight="semibold" style={styles.value}>
        {value}
      </AppText>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 14 },
    muted: { color: colors.muted },
    lines: { gap: 8 },
    line: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
    value: { flexShrink: 1, textAlign: 'right' },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    note: { gap: 8, borderRadius: radius.md, backgroundColor: colors.infoSoft, padding: 12 },
    warning: { gap: 8, borderRadius: radius.md, backgroundColor: colors.warningSoft, padding: 12 },
    footer: {
      gap: 8,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 14,
    },
  })
);
