import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { Day } from '../../../core/models/clinic';
import { clinicApi } from '../../../core/services/clinic-api';
import { apiErrorMessage } from '../../../core/utils/format';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { ClinicDayPicker } from '../clinic-day-picker/clinic-day-picker';
import { ErrorNote } from '../error-note/error-note';
import { Skeleton } from '../skeleton/skeleton';

interface Slot {
  startsAt: string;
  time: string;
}

interface Props {
  branchId: number | null;
  optometristId?: number | null;
  durationMinutes?: number;
  date: Day;
  onDateChange: (date: Day) => void;
  startsAt: string | null;
  onStartsAtChange: (startsAt: string | null) => void;
  /** Hoy en la óptica: no se agenda antes. */
  today: Day;
}

/** Fecha y horarios libres de una sucursal (y de un optometrista, si se indica). */
export function ClinicSlotPicker({
  branchId,
  optometristId = null,
  durationMinutes = 30,
  date,
  onDateChange,
  startsAt,
  onStartsAtChange,
  today,
}: Props) {
  const t = useT();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [closed, setClosed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const chosen = useRef(startsAt);
  chosen.current = startsAt;
  const reset = useRef(onStartsAtChange);
  reset.current = onStartsAtChange;

  useEffect(() => {
    if (!date || branchId === null) return;
    let stale = false;
    setLoading(true);
    setError('');
    clinicApi
      .availability({
        date,
        branchId,
        optometristId: optometristId ?? undefined,
        durationMinutes,
      })
      .then((availability) => {
        if (stale) return;
        setSlots(availability.slots);
        setClosed(availability.closed);
        if (
          chosen.current &&
          !availability.slots.some((slot) => slot.startsAt === chosen.current)
        ) {
          reset.current(null);
        }
      })
      .catch((reason: unknown) => {
        if (!stale) setError(apiErrorMessage(reason));
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [date, branchId, optometristId, durationMinutes]);

  return (
    <View style={styles.box}>
      <ClinicDayPicker
        label={t('agenda.slots.date')}
        value={date}
        min={today}
        today={today}
        onChange={onDateChange}
      />
      <View style={styles.times}>
        <AppText weight="medium">{t('agenda.slots.time')}</AppText>
        {loading ? (
          <View style={styles.chips}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Skeleton key={n} style={styles.skeleton} />
            ))}
          </View>
        ) : error ? (
          <ErrorNote message={error} />
        ) : slots.length === 0 ? (
          <AppText variant="small" style={styles.muted}>
            {t(closed ? 'agenda.slots.closed' : 'agenda.slots.none')}
          </AppText>
        ) : (
          <View style={styles.chips}>
            {slots.map((slot) => {
              const active = slot.startsAt === startsAt;
              return (
                <Pressable
                  key={slot.startsAt}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => onStartsAtChange(slot.startsAt)}
                >
                  <AppText weight="semibold" style={[styles.time, active && styles.timeActive]}>
                    {slot.time}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 16 },
    times: { gap: 8 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      minHeight: 40,
      minWidth: 76,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
      paddingHorizontal: 16,
    },
    chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
    time: { fontVariant: ['tabular-nums'] },
    timeActive: { color: colors.onBrand },
    skeleton: { width: 76, height: 40, borderRadius: radius.pill },
    muted: { color: colors.muted },
  })
);
