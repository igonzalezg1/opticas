import { useState } from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import {
  addMonths,
  dayNumber,
  monthTitle,
  monthWeeks,
  sameMonth,
  weekdayInitials,
} from '../../../core/utils/calendar';
import { calendarDate } from '../../../core/utils/dates';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';
import { Modal } from '../modal/modal';
import { styles as selectStyles } from '../select/select.styles';

interface Props {
  label: string;
  value: string;
  onChange: (day: string) => void;
  /** Días anteriores no se pueden elegir. */
  min?: string;
  max?: string;
  /** Hoy en la óptica: se resalta y lo usa el botón «Hoy». */
  today: string;
  error?: string | false | null;
  /** Aspecto de filtro redondeado, sin etiqueta encima. */
  pill?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Día del calendario: el campo abre una hoja con el mes, porque no hay selector nativo. */
export function ClinicDayPicker({
  label,
  value,
  onChange,
  min,
  max,
  today,
  error,
  pill = false,
  style,
}: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(value || today);
  const weeks = monthWeeks(shown);
  const disabled = (day: string) => (!!min && day < min) || (!!max && day > max);

  const show = () => {
    setShown(value || today);
    setOpen(true);
  };
  const pick = (day: string) => {
    onChange(day);
    setOpen(false);
  };

  return (
    <View style={style}>
      {pill ? null : (
        <AppText weight="medium" style={selectStyles.label}>
          {label}
        </AppText>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? calendarDate(value) : ''}`}
        style={[selectStyles.field, pill && selectStyles.pill, !!error && selectStyles.invalid]}
        onPress={show}
      >
        <AppText numberOfLines={1} style={[selectStyles.value, pill && selectStyles.pillValue]}>
          {value ? calendarDate(value) : t('shared.select.placeholder')}
        </AppText>
        <Icon name="calendar-days" size={18} color={colors.muted} />
      </Pressable>
      {error ? (
        <AppText style={selectStyles.error} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}

      <Modal open={open} title={label} onClose={() => setOpen(false)}>
        <View style={styles.head}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.previous')}
            hitSlop={8}
            style={styles.round}
            onPress={() => setShown(addMonths(shown, -1))}
          >
            <Icon name="chevron-left" size={18} color={colors.text} />
          </Pressable>
          <AppText weight="semibold" accessibilityRole="header">
            {monthTitle(shown)}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.next')}
            hitSlop={8}
            style={styles.round}
            onPress={() => setShown(addMonths(shown, 1))}
          >
            <Icon name="chevron-right" size={18} color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.week}>
          {weekdayInitials().map((initial, index) => (
            <AppText key={index} variant="small" style={styles.initial}>
              {initial}
            </AppText>
          ))}
        </View>
        {weeks.map((week) => (
          <View key={week[0]} style={styles.week}>
            {week.map((day) => {
              const selected = day === value;
              const inMonth = sameMonth(day, shown);
              return (
                <Pressable
                  key={day}
                  accessibilityRole="button"
                  accessibilityLabel={calendarDate(day)}
                  accessibilityState={{ selected, disabled: disabled(day) }}
                  disabled={disabled(day)}
                  style={[styles.day, day === today && styles.today, selected && styles.selected]}
                  onPress={() => pick(day)}
                >
                  <AppText
                    weight={selected || day === today ? 'bold' : 'regular'}
                    style={[
                      !inMonth && styles.outside,
                      disabled(day) && styles.disabledDay,
                      selected && styles.selectedText,
                    ]}
                  >
                    {dayNumber(day)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ))}
        <Pressable
          accessibilityRole="button"
          disabled={disabled(today)}
          style={styles.todayButton}
          onPress={() => pick(today)}
        >
          <AppText weight="semibold" style={styles.todayLabel}>
            {t('common.today')}
          </AppText>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    round: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
    },
    week: { flexDirection: 'row' },
    initial: { flex: 1, textAlign: 'center', color: colors.muted, paddingBottom: 6 },
    day: {
      flex: 1,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
    },
    today: { borderWidth: 1, borderColor: colors.borderStrong },
    selected: { backgroundColor: colors.brand, borderColor: colors.brand },
    selectedText: { color: colors.onBrand },
    outside: { color: colors.subtle },
    disabledDay: { opacity: 0.3 },
    todayButton: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 16, marginTop: 8 },
    todayLabel: { color: colors.brandText },
  })
);
