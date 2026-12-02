import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../core/i18n/use-t';
import { Day, FollowUp, Patient } from '../../core/models/clinic';
import { clinicApi } from '../../core/services/clinic-api';
import { useToasts } from '../../core/services/toast';
import { addDays } from '../../core/utils/calendar';
import { apiErrorMessage } from '../../core/utils/format';
import { AppText } from '../../shared/components/app-text/app-text';
import { Avatar } from '../../shared/components/avatar/avatar';
import { Button } from '../../shared/components/button/button';
import { ClinicDayPicker } from '../../shared/components/clinic-day-picker/clinic-day-picker';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Modal } from '../../shared/components/modal/modal';
import { PatientSearch } from '../../shared/components/patient-search/patient-search';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, radius, themed } from '../../shared/theme';

export type FollowUpAction = 'done' | 'snooze' | 'dismiss' | 'create';

interface Props {
  action: FollowUpAction | null;
  target: FollowUp | null;
  today: Day;
  onClose: () => void;
  onSaved: () => void;
}

/** Hoja para marcar hecho, posponer, descartar o crear un seguimiento. */
export function FollowUpActionSheet({ action, target, today, onClose, onSaved }: Props) {
  const t = useT();
  const toasts = useToasts();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [snoozeDay, setSnoozeDay] = useState<Day>(today);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [note, setNote] = useState('');
  const [createDay, setCreateDay] = useState<Day>(today);

  useEffect(() => {
    if (!action) return;
    setError('');
    setResult('');
    setSnoozeDay(addDays(today, 1));
    setPatient(null);
    setNote('');
    setCreateDay(today);
  }, [action, target, today]);

  const submit = async () => {
    if (!action || saving) return;
    setSaving(true);
    setError('');
    try {
      if (action === 'create') {
        if (!patient || !note.trim()) {
          setError(t('crm.new.errors.missing'));
          return;
        }
        await clinicApi.createFollowUp({
          patientId: patient.id,
          dueOn: createDay,
          note: note.trim(),
        });
        toasts.success(t('crm.new.saved'));
      } else if (target) {
        if (action === 'done')
          await clinicApi.completeFollowUp(target.id, result.trim() || undefined);
        else if (action === 'snooze') await clinicApi.snoozeFollowUp(target.id, snoozeDay);
        else await clinicApi.dismissFollowUp(target.id);
        toasts.success(t(`crm.${action}.saved`));
      }
      onSaved();
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={action !== null} title={action ? t(`crm.${action}.title`) : ''} onClose={onClose}>
      <View style={styles.box}>
        {target?.patient ? <AppText style={styles.muted}>{target.patient.fullName}</AppText> : null}

        {action === 'done' ? (
          <TextField
            label={t('crm.done.result')}
            placeholder={t('crm.done.placeholder')}
            multiline
            maxLength={500}
            value={result}
            onChangeText={setResult}
          />
        ) : null}

        {action === 'snooze' ? (
          <>
            <View style={styles.chips}>
              {[
                { days: 1, label: t('crm.snooze.tomorrow') },
                { days: 3, label: t('crm.snooze.in3') },
                { days: 7, label: t('crm.snooze.in7') },
              ].map((option) => (
                <Pressable
                  key={option.days}
                  accessibilityRole="button"
                  accessibilityState={{ selected: snoozeDay === addDays(today, option.days) }}
                  style={[
                    styles.chip,
                    snoozeDay === addDays(today, option.days) && styles.chipActive,
                  ]}
                  onPress={() => setSnoozeDay(addDays(today, option.days))}
                >
                  <AppText
                    weight="semibold"
                    style={
                      snoozeDay === addDays(today, option.days) ? styles.chipTextActive : undefined
                    }
                  >
                    {option.label}
                  </AppText>
                </Pressable>
              ))}
            </View>
            <ClinicDayPicker
              label={t('crm.snooze.custom')}
              value={snoozeDay}
              min={today}
              today={today}
              onChange={setSnoozeDay}
            />
          </>
        ) : null}

        {action === 'dismiss' ? (
          <AppText style={styles.muted}>{t('crm.dismiss.body')}</AppText>
        ) : null}

        {action === 'create' ? (
          <>
            {patient ? (
              <View style={styles.chosen}>
                <Avatar name={patient.fullName} size={36} colorKey={patient.id} />
                <AppText weight="semibold" numberOfLines={1} style={styles.flex}>
                  {patient.fullName}
                </AppText>
                <Button
                  size="sm"
                  variant="ghost"
                  label={t('agenda.new.change')}
                  onPress={() => setPatient(null)}
                />
              </View>
            ) : (
              <PatientSearch onPicked={setPatient} />
            )}
            <TextField
              label={t('crm.new.note')}
              placeholder={t('crm.new.notePlaceholder')}
              maxLength={200}
              value={note}
              onChangeText={setNote}
            />
            <ClinicDayPicker
              label={t('crm.new.dueOn')}
              value={createDay}
              min={today}
              today={today}
              onChange={setCreateDay}
            />
          </>
        ) : null}

        <ErrorNote message={error} />
        <Button
          variant={action === 'dismiss' ? 'danger' : 'dark'}
          label={action ? t(`crm.${action}.confirm`) : ''}
          disabled={saving}
          onPress={submit}
        />
        <Button variant="ghost" label={t('common.cancel')} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 14 },
    flex: { flex: 1 },
    muted: { color: colors.muted },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
    chosen: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  })
);
