import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tCount } from '../../core/i18n/i18n';
import { useT } from '../../core/i18n/use-t';
import { Patient } from '../../core/models/clinic';
import { clinicApi } from '../../core/services/clinic-api';
import { RootStackParamList } from '../../core/services/navigation';
import { usePaged } from '../../core/services/use-paged';
import { formatPhone } from '../../core/utils/mexico';
import { AppText } from '../../shared/components/app-text/app-text';
import { Avatar } from '../../shared/components/avatar/avatar';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { InboxBell } from '../../shared/components/inbox-bell/inbox-bell';
import { Screen } from '../../shared/components/screen/screen';
import { Segmented } from '../../shared/components/segmented/segmented';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { colors, gutter, radius, themed } from '../../shared/theme';

type Scope = 'all' | 'patients' | 'prospects';

const DEBOUNCE_MS = 250;
const PAGE_SIZE = 20;

/** Lista de pacientes con búsqueda y filtro de prospectos. */
export function PatientsPage() {
  const t = useT();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<NativeStackScreenProps<RootStackParamList, 'Patients'>['route']>();
  const created = route.params?.created;

  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('all');

  useEffect(() => {
    const text = typed.trim();
    const timer = setTimeout(() => setQuery(text), text ? DEBOUNCE_MS : 0);
    return () => clearTimeout(timer);
  }, [typed]);

  const fetchPage = useCallback(
    (page: number) =>
      clinicApi.patients({
        q: query,
        prospects: scope === 'prospects' ? true : scope === 'patients' ? false : undefined,
        page,
        limit: PAGE_SIZE,
      }),
    [query, scope]
  );
  const list = usePaged(fetchPage);
  const refresh = useRef(list.refresh);
  refresh.current = list.refresh;

  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) refresh.current();
      seen.current = true;
    }, [])
  );

  useEffect(() => {
    if (created !== undefined) refresh.current();
  }, [created]);

  const searching = query !== '' || scope !== 'all';

  const header = (
    <View style={styles.header}>
      <TextField
        icon="magnifying-glass"
        accessibilityLabel={t('patients.search.label')}
        placeholder={t('patients.search.placeholder')}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        value={typed}
        onChangeText={setTyped}
      />
      <Segmented<Scope>
        accessibilityLabel={t('patients.filter.label')}
        value={scope}
        options={[
          { value: 'all', label: t('patients.filter.all') },
          { value: 'patients', label: t('patients.filter.patients') },
          { value: 'prospects', label: t('patients.filter.prospects') },
        ]}
        onChange={setScope}
      />
      <ErrorNote message={list.error} />
      {!list.loading && list.items.length > 0 ? (
        <AppText variant="small" style={styles.muted}>
          {tCount('patients.count', list.total)}
        </AppText>
      ) : null}
    </View>
  );

  const empty = list.loading ? (
    <View style={styles.skeletons}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Skeleton key={n} style={styles.skeleton} />
      ))}
    </View>
  ) : list.error ? null : (
    <Card style={styles.empty}>
      {searching ? (
        <AppText variant="h3">{t('patients.search.empty')}</AppText>
      ) : (
        <>
          <AppText variant="h3">{t('patients.empty.title')}</AppText>
          <AppText style={styles.muted}>{t('patients.empty.body')}</AppText>
          <Button
            label={t('patients.empty.action')}
            onPress={() => navigation.navigate('NewPatient')}
          />
        </>
      )}
    </Card>
  );

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.title}>
          <View style={styles.flex}>
            <AppText variant="h1" accessibilityRole="header">
              {t('patients.title')}
            </AppText>
            <AppText style={styles.muted}>{t('patients.lead')}</AppText>
          </View>
          <InboxBell />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('patients.new')}
            style={({ pressed }) => [styles.add, pressed && styles.pressed]}
            onPress={() => navigation.navigate('NewPatient')}
          >
            <Icon name="user-plus" size={22} color={colors.onBrand} />
          </Pressable>
        </View>
        <FlatList
          data={list.loading ? [] : list.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={empty ?? undefined}
          ItemSeparatorComponent={Separator}
          renderItem={({ item }) => (
            <PatientRow
              patient={item}
              onOpen={() => navigation.navigate('Patient', { id: item.id })}
            />
          )}
          ListFooterComponent={
            list.loadingMore ? (
              <ActivityIndicator style={styles.more} color={colors.brandText} />
            ) : undefined
          }
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.5}
          refreshing={list.refreshing}
          onRefresh={list.refresh}
        />
      </SafeAreaView>
    </Screen>
  );
}

function PatientRow({ patient, onOpen }: { patient: Patient; onOpen: () => void }) {
  const t = useT();
  const details = [
    patient.phone ? formatPhone(patient.phone) : t('patients.noPhone'),
    patient.age !== null ? t('patients.age', { age: patient.age }) : null,
    patient.email,
  ].filter(Boolean);
  return (
    <Card onPress={onOpen} accessibilityLabel={patient.fullName} style={styles.row}>
      <Avatar name={patient.fullName} size={44} colorKey={patient.id} />
      <View style={styles.flex}>
        <View style={styles.nameLine}>
          <AppText weight="semibold" numberOfLines={1} style={styles.name}>
            {patient.fullName}
          </AppText>
          {patient.isProspect ? <Badge tone="info" label={t('patients.prospect')} /> : null}
        </View>
        <AppText variant="small" style={styles.muted} numberOfLines={1}>
          {details.join(' · ')}
        </AppText>
      </View>
      <Icon name="chevron-right" size={18} color={colors.subtle} />
    </Card>
  );
}

const Separator = () => <View style={styles.separator} />;

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    title: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: gutter,
      paddingTop: 8,
      paddingBottom: 12,
    },
    add: {
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.brand,
    },
    pressed: { opacity: 0.7 },
    flex: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40 },
    header: { gap: 14, marginBottom: 16 },
    muted: { color: colors.muted },
    separator: { height: 10 },
    skeletons: { gap: 10 },
    skeleton: { height: 76, borderRadius: radius.lg },
    empty: { gap: 12 },
    more: { marginVertical: 20 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68 },
    nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    name: { flexShrink: 1 },
  })
);
