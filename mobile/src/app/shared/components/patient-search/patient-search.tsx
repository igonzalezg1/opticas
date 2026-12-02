import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { Patient } from '../../../core/models/clinic';
import { clinicApi } from '../../../core/services/clinic-api';
import { formatPhone } from '../../../core/utils/mexico';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Avatar } from '../avatar/avatar';
import { Card } from '../card/card';
import { Skeleton } from '../skeleton/skeleton';
import { TextField } from '../text-field/text-field';

const DEBOUNCE_MS = 250;
const MIN_CHARS = 2;

interface Props {
  label?: string;
  onPicked: (patient: Patient) => void;
}

/** Busca pacientes por nombre, teléfono o correo y avisa con `onPicked` cuál se eligió. */
export function PatientSearch({ label, onPicked }: Props) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(false);
  const text = query.trim();
  const searching = text.length >= MIN_CHARS;

  useEffect(() => {
    if (!searching) return;
    let stale = false;
    setLoading(true);
    const timer = setTimeout(() => {
      clinicApi
        .patients({ q: text, limit: 8 })
        .then((page) => {
          if (!stale) setResults(page.items);
        })
        .catch(() => {
          if (!stale) setResults([]);
        })
        .finally(() => {
          if (!stale) setLoading(false);
        });
    }, DEBOUNCE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [searching, text]);

  const pick = (patient: Patient) => {
    setQuery('');
    setResults([]);
    onPicked(patient);
  };

  return (
    <View style={styles.box}>
      <TextField
        label={label ?? t('patients.search.label')}
        icon="magnifying-glass"
        placeholder={t('patients.search.placeholder')}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        value={query}
        onChangeText={setQuery}
      />
      {searching ? (
        loading ? (
          <Skeleton style={styles.skeleton} />
        ) : (
          <Card flush>
            {results.length === 0 ? (
              <AppText style={styles.empty}>{t('patients.search.empty')}</AppText>
            ) : (
              results.map((patient, index) => (
                <Pressable
                  key={patient.id}
                  accessibilityRole="button"
                  accessibilityLabel={patient.fullName}
                  style={({ pressed }) => [
                    styles.row,
                    index > 0 && styles.divider,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => pick(patient)}
                >
                  <Avatar name={patient.fullName} size={36} colorKey={patient.id} />
                  <View style={styles.text}>
                    <AppText weight="semibold" numberOfLines={1}>
                      {patient.fullName}
                    </AppText>
                    <AppText variant="small" style={styles.muted} numberOfLines={1}>
                      {patient.phone ? formatPhone(patient.phone) : t('patients.noPhone')}
                    </AppText>
                  </View>
                </Pressable>
              ))
            )}
          </Card>
        )
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 8 },
    skeleton: { height: 56, borderRadius: 16 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 56 },
    divider: { borderTopWidth: 1, borderTopColor: colors.border },
    pressed: { opacity: 0.6 },
    text: { flex: 1 },
    muted: { color: colors.muted },
    empty: { padding: 16, color: colors.muted },
  })
);
