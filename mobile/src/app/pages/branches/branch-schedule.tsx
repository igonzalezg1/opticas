import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { t as translate } from '../../core/i18n/i18n';
import { useT } from '../../core/i18n/use-t';
import { BranchSchedule, TimeRange } from '../../core/models/models';
import { deviceToday } from '../../core/utils/calendar';
import { calendarDate } from '../../core/utils/dates';
import {
  defaultSchedule,
  MAX_RANGES_PER_DAY,
  nextRange,
  scheduleError,
  typedTime,
} from '../../core/utils/schedule';
import { AppText } from '../../shared/components/app-text/app-text';
import { Checkbox } from '../../shared/components/checkbox/checkbox';
import { ClinicDayPicker } from '../../shared/components/clinic-day-picker/clinic-day-picker';
import { Icon } from '../../shared/components/icon/icon';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, radius, themed } from '../../shared/theme';

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const dayName = (day: number) => translate(`settings.schedule.days.${DAY_KEYS[day]}`);

/** El primer problema del horario, ya con el nombre del día; vacío si se puede guardar. */
export function scheduleProblem(schedule: BranchSchedule | null): string {
  const problem = schedule && scheduleError(schedule);
  if (!problem) return '';
  return translate(`settings.schedule.errors.${problem.error}`, {
    day: problem.day === null ? '' : dayName(problem.day).toLowerCase(),
  });
}

interface Props {
  /** `null` es sin horario. */
  value: BranchSchedule | null;
  onChange: (value: BranchSchedule | null) => void;
}

/** Horario de atención de una sucursal: días de la semana con sus tramos y días cerrados. */
export function BranchScheduleEditor({ value, onChange }: Props) {
  const t = useT();
  const today = deviceToday();
  // Lo que se tenía marcado al quitar el horario, por si se vuelve a poner.
  const kept = useRef<BranchSchedule>(defaultSchedule());

  const setEnabled = (enabled: boolean) => {
    if (value) kept.current = value;
    onChange(enabled ? kept.current : null);
  };

  const setDay = (day: number, update: (ranges: TimeRange[]) => TimeRange[]) => {
    if (!value) return;
    onChange({
      ...value,
      week: value.week.map((ranges, index) => (index === day ? update(ranges) : ranges)),
    });
  };

  const setTime = (day: number, position: number, key: keyof TimeRange, text: string) =>
    setDay(day, (ranges) =>
      ranges.map((range, index) =>
        index === position ? { ...range, [key]: typedTime(text) } : range
      )
    );

  const setDates = (closedDates: string[]) => {
    if (value) onChange({ ...value, closedDates });
  };

  return (
    <View style={styles.box}>
      <Checkbox
        label={t('settings.schedule.enable')}
        hint={t('settings.schedule.enableHint')}
        checked={value !== null}
        onChange={setEnabled}
      />

      {value ? (
        <>
          <View style={styles.week}>
            {value.week.map((ranges, day) => (
              <View key={DAY_KEYS[day]} style={[styles.day, day > 0 && styles.dayDivider]}>
                <Checkbox
                  label={dayName(day)}
                  hint={ranges.length ? undefined : t('settings.schedule.closed')}
                  checked={ranges.length > 0}
                  onChange={() => setDay(day, (current) => (current.length ? [] : [nextRange([])]))}
                />
                {ranges.map((range, position) => (
                  <View key={position} style={styles.range}>
                    <TextField
                      containerStyle={styles.time}
                      accessibilityLabel={t('settings.schedule.opens', { day: dayName(day) })}
                      placeholder="09:00"
                      keyboardType="number-pad"
                      maxLength={5}
                      value={range.from}
                      onChangeText={(text) => setTime(day, position, 'from', text)}
                    />
                    <AppText style={styles.muted}>–</AppText>
                    <TextField
                      containerStyle={styles.time}
                      accessibilityLabel={t('settings.schedule.closes', { day: dayName(day) })}
                      placeholder="18:00"
                      keyboardType="number-pad"
                      maxLength={5}
                      value={range.to}
                      onChangeText={(text) => setTime(day, position, 'to', text)}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('settings.schedule.removeRange', {
                        day: dayName(day),
                      })}
                      hitSlop={8}
                      onPress={() =>
                        setDay(day, (current) => current.filter((_, index) => index !== position))
                      }
                      style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
                    >
                      <Icon name="x-mark" size={20} color={colors.text} />
                    </Pressable>
                  </View>
                ))}
                {ranges.length && ranges.length < MAX_RANGES_PER_DAY ? (
                  <AppText
                    weight="semibold"
                    accessibilityRole="button"
                    accessibilityLabel={t('settings.schedule.addRangeTo', { day: dayName(day) })}
                    onPress={() => setDay(day, (current) => [...current, nextRange(current)])}
                    style={styles.link}
                  >
                    {t('settings.schedule.addRange')}
                  </AppText>
                ) : null}
              </View>
            ))}
          </View>

          <View>
            <AppText weight="semibold">{t('settings.schedule.closedDates')}</AppText>
            <AppText variant="small" style={styles.hint}>
              {t('settings.schedule.closedDatesHint')}
            </AppText>
          </View>
          <ClinicDayPicker
            label={t('settings.schedule.addDate')}
            value=""
            min={today}
            today={today}
            onChange={(date) => setDates([...new Set([...value.closedDates, date])].sort())}
          />
          {value.closedDates.length ? (
            <View style={styles.dates}>
              {value.closedDates.map((date) => (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityLabel={t('settings.schedule.removeDate', {
                    date: calendarDate(date),
                  })}
                  onPress={() => setDates(value.closedDates.filter((item) => item !== date))}
                  style={({ pressed }) => [styles.date, pressed && styles.pressed]}
                >
                  <AppText variant="small" weight="medium" style={styles.dateText}>
                    {calendarDate(date)}
                  </AppText>
                  <Icon name="x-mark" size={16} color={colors.text} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 16 },
    pressed: { opacity: 0.6 },
    muted: { color: colors.muted },
    hint: { marginTop: 2, color: colors.muted },
    week: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
    },
    day: { gap: 8, paddingVertical: 8 },
    dayDivider: { borderTopWidth: 1, borderTopColor: colors.border },
    range: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 36 },
    time: { flex: 1 },
    remove: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    link: { paddingLeft: 36, paddingVertical: 4, fontSize: 14, color: colors.accentText },
    dates: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    date: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 36,
      paddingHorizontal: 14,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
    },
    dateText: { fontVariant: ['tabular-nums'] },
  })
);
