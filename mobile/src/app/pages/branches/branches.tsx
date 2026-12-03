import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../core/i18n/use-t';
import { Branch, BranchSchedule, MexicoState } from '../../core/models/models';
import { api } from '../../core/services/api';
import { useToasts } from '../../core/services/toast';
import { apiErrorMessage } from '../../core/utils/format';
import { MapPoint, pointOf } from '../../core/utils/map';
import { addressLine } from '../../core/utils/mexico';
import { addressFromPostalCode, cleanPostalCode, isPostalCode } from '../../core/utils/postal';
import { NeighborhoodField } from '../../shared/components/address-fields/neighborhood-field';
import { usePostalCode } from '../../shared/components/address-fields/use-postal-code';
import { AppText } from '../../shared/components/app-text/app-text';
import { Badge } from '../../shared/components/badge/badge';
import { Button } from '../../shared/components/button/button';
import { Card } from '../../shared/components/card/card';
import { ErrorNote } from '../../shared/components/error-note/error-note';
import { Icon } from '../../shared/components/icon/icon';
import { Modal } from '../../shared/components/modal/modal';
import { PageHeader } from '../../shared/components/page-header/page-header';
import { Screen } from '../../shared/components/screen/screen';
import { Select } from '../../shared/components/select/select';
import { Skeleton } from '../../shared/components/skeleton/skeleton';
import { TextField } from '../../shared/components/text-field/text-field';
import { MapPicker } from '../../shared/components/map-picker/map-picker';
import { colors, gutter, radius, themed } from '../../shared/theme';
import { BranchScheduleEditor, scheduleProblem } from './branch-schedule';

const emptyForm = () => ({
  name: '',
  street: '',
  neighborhood: '',
  city: '',
  state: '',
  postalCode: '',
  phone: '',
  whatsapp: '',
  hours: '',
  timezone: '',
});

type BranchForm = ReturnType<typeof emptyForm>;

/** Las sucursales de la óptica: domicilio, contacto y zona horaria de cada una. */
export function BranchesPage() {
  const t = useT();
  const toasts = useToasts();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [states, setStates] = useState<MexicoState[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  /** `null` = cerrado; `0` = sucursal nueva; otro = la que se edita. */
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<BranchForm>(emptyForm());
  const [point, setPoint] = useState<MapPoint | null>(null);
  const [schedule, setSchedule] = useState<BranchSchedule | null>(null);
  const postal = usePostalCode();

  useEffect(() => {
    Promise.all([api.branches(), api.states()])
      .then(([loadedBranches, loadedStates]) => {
        setBranches(loadedBranches);
        setStates(loadedStates);
      })
      .catch((reason: unknown) => setError(apiErrorMessage(reason)))
      .finally(() => setLoading(false));
  }, []);

  const timezones = useMemo(
    () => [...new Set(states.map((state) => state.timezone))].sort(),
    [states]
  );

  const stateName = (code: string | null) =>
    states.find((state) => state.code === code)?.name ?? '';

  const place = (branch: Branch) =>
    addressLine({ ...branch, state: stateName(branch.state) }) || t('settings.branches.noAddress');

  const open = (branch?: Branch) => {
    setFormError('');
    setForm(
      branch
        ? {
            name: branch.name,
            street: branch.street ?? '',
            neighborhood: branch.neighborhood ?? '',
            city: branch.city ?? '',
            state: branch.state ?? '',
            postalCode: branch.postalCode ?? '',
            phone: branch.phone ?? '',
            whatsapp: branch.whatsapp ?? '',
            hours: branch.hours ?? '',
            timezone: branch.timezone,
          }
        : emptyForm()
    );
    const saved = branch ? pointOf(branch) : null;
    setPoint(saved);
    setSchedule(branch?.schedule ?? null);
    postal.reset();
    if (branch?.postalCode && isPostalCode(branch.postalCode)) {
      postal.lookUp(branch.postalCode, true).then((info) => {
        if (info && !saved) setPoint({ latitude: info.latitude, longitude: info.longitude });
      });
    }
    setEditingId(branch?.id ?? 0);
  };

  /** El código postal llena estado, municipio, colonia y zona horaria, y ubica el mapa. */
  const onPostalCode = async (raw: string) => {
    const code = cleanPostalCode(raw);
    setForm((current) => ({ ...current, postalCode: code }));
    if (!isPostalCode(code)) {
      postal.reset();
      return;
    }
    const info = await postal.lookUp(code);
    if (!info) return;
    const state = states.find((item) => item.code === info.state);
    setForm((current) => ({
      ...current,
      ...addressFromPostalCode(current, info),
      timezone: state && info.state !== current.state ? state.timezone : current.timezone,
    }));
    setPoint({ latitude: info.latitude, longitude: info.longitude });
  };

  /** Al elegir estado se propone su zona horaria. */
  const onState = (code: string) => {
    const state = states.find((item) => item.code === code);
    setForm((current) => ({
      ...current,
      state: code,
      timezone: state ? state.timezone : current.timezone,
    }));
  };

  const replace = (updated: Branch) =>
    setBranches((list) => list.map((item) => (item.id === updated.id ? updated : item)));

  const save = async () => {
    if (editingId === null || saving || form.name.trim().length < 2) return;
    const problem = scheduleProblem(schedule);
    setFormError(problem);
    if (problem) return;
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      street: form.street.trim(),
      neighborhood: form.neighborhood.trim(),
      city: form.city.trim(),
      state: form.state || undefined,
      postalCode: form.postalCode.trim() || undefined,
      phone: form.phone.trim(),
      whatsapp: form.whatsapp.trim(),
      hours: form.hours.trim(),
      schedule,
      timezone: form.timezone || undefined,
      ...(point ?? {}),
    };
    try {
      if (editingId === 0) {
        const created = await api.createBranch(payload);
        setBranches((list) => [...list, created]);
        toasts.success(t('settings.branches.created'));
      } else {
        replace(await api.updateBranch(editingId, payload));
        toasts.success(t('settings.branches.saved'));
      }
      setEditingId(null);
    } catch (reason) {
      setFormError(apiErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (branch: Branch) => {
    setError('');
    try {
      replace(await api.updateBranch(branch.id, { active: !branch.active }));
    } catch (reason) {
      setError(apiErrorMessage(reason));
    }
  };

  const field = (key: keyof BranchForm) => ({
    value: form[key],
    onChangeText: (value: string) => setForm((current) => ({ ...current, [key]: value })),
  });

  return (
    <Screen tone="surface">
      <SafeAreaView style={styles.screen} edges={['top']}>
        <PageHeader title={t('settings.branches.title')} subtitle={t('settings.branches.lead')} />
        <ScrollView contentContainerStyle={styles.scroll}>
          <Button
            variant="dark"
            icon="plus"
            label={t('settings.branches.add')}
            onPress={() => open()}
          />
          <ErrorNote message={error} />
          {loading ? (
            <Skeleton style={styles.skeleton} />
          ) : (
            branches.map((branch) => (
              <Card key={branch.id} style={[styles.card, !branch.active && styles.inactive]}>
                <View style={styles.row}>
                  <View style={styles.iconBadge}>
                    <Icon name="map-pin" size={20} color={colors.accentText} />
                  </View>
                  <View style={styles.flex}>
                    <View style={styles.titleRow}>
                      <AppText weight="semibold" style={styles.flex}>
                        {branch.name}
                      </AppText>
                      {branch.active ? null : (
                        <Badge tone="neutral" label={t('settings.branches.inactive')} />
                      )}
                    </View>
                    <AppText variant="small" style={styles.muted}>
                      {place(branch)}
                    </AppText>
                    {branch.hours ? (
                      <AppText variant="small" style={styles.muted}>
                        {branch.hours}
                      </AppText>
                    ) : null}
                    <AppText variant="small" style={styles.subtle}>
                      {branch.timezone}
                    </AppText>
                  </View>
                </View>
                <View style={styles.actions}>
                  <Button
                    size="sm"
                    variant="secondary"
                    label={t('settings.branches.edit')}
                    onPress={() => open(branch)}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    label={t(
                      branch.active ? 'settings.branches.deactivate' : 'settings.branches.activate'
                    )}
                    onPress={() => toggle(branch)}
                  />
                </View>
              </Card>
            ))
          )}
        </ScrollView>

        <Modal
          open={editingId !== null}
          title={t(editingId ? 'settings.branches.edit' : 'settings.branches.add')}
          onClose={() => setEditingId(null)}
        >
          <View style={styles.form}>
            <TextField label={t('settings.branches.name')} maxLength={80} {...field('name')} />
            <TextField
              label={t('settings.branches.street')}
              maxLength={160}
              autoComplete="street-address"
              {...field('street')}
            />
            <View>
              <TextField
                label={t('settings.branches.postalCode')}
                keyboardType="number-pad"
                maxLength={5}
                autoComplete="postal-code"
                value={form.postalCode}
                onChangeText={onPostalCode}
              />
              <AppText variant="small" style={styles.hint}>
                {postal.note || t('location.postalHint')}
              </AppText>
            </View>
            <NeighborhoodField
              label={t('settings.branches.neighborhood')}
              value={form.neighborhood}
              options={postal.neighborhoods}
              onChange={(value) => setForm((current) => ({ ...current, neighborhood: value }))}
            />
            <Select
              label={t('settings.branches.state')}
              placeholder={t('settings.branches.stateChoose')}
              value={form.state || null}
              options={states.map((state) => ({ value: state.code, label: state.name }))}
              onChange={onState}
            />
            <TextField label={t('settings.branches.city')} maxLength={120} {...field('city')} />
            <View>
              <AppText style={styles.mapLabel}>{t('location.mapTitle')}</AppText>
              {point ? <MapPicker point={point} onChange={setPoint} /> : null}
              <AppText variant="small" style={styles.hint}>
                {t(point ? 'location.mapHint' : 'location.mapEmpty')}
              </AppText>
            </View>
            <TextField
              label={t('settings.branches.phone')}
              keyboardType="phone-pad"
              maxLength={20}
              {...field('phone')}
            />
            <TextField
              label={t('settings.branches.whatsapp')}
              keyboardType="phone-pad"
              maxLength={20}
              {...field('whatsapp')}
            />
            <View>
              <AppText style={styles.mapLabel}>{t('settings.branches.hours')}</AppText>
              <BranchScheduleEditor value={schedule} onChange={setSchedule} />
              {schedule ? (
                <AppText variant="small" style={styles.hint}>
                  {t('settings.branches.hoursFromSchedule')}
                </AppText>
              ) : (
                <TextField
                  containerStyle={styles.hoursText}
                  accessibilityLabel={t('settings.branches.hours')}
                  placeholder={t('settings.branches.hoursPlaceholder')}
                  maxLength={160}
                  {...field('hours')}
                />
              )}
            </View>
            <View>
              <Select
                label={t('settings.branches.timezone')}
                value={form.timezone || null}
                options={timezones.map((zone) => ({ value: zone, label: zone }))}
                onChange={(zone) => setForm((current) => ({ ...current, timezone: zone }))}
              />
              <AppText variant="small" style={styles.hint}>
                {t('settings.branches.timezoneHint')}
              </AppText>
            </View>
            <ErrorNote message={formError} />
            <View style={styles.footer}>
              <Button
                variant="ghost"
                label={t('settings.branches.cancel')}
                onPress={() => setEditingId(null)}
              />
              <Button
                variant="dark"
                label={t('settings.branches.save')}
                disabled={saving || form.name.trim().length < 2}
                onPress={save}
              />
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1 },
    flex: { flex: 1 },
    scroll: { paddingHorizontal: gutter, paddingBottom: 40, gap: 14 },
    skeleton: { height: 112, borderRadius: radius.lg },
    card: { gap: 14 },
    inactive: { opacity: 0.6 },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    iconBadge: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      backgroundColor: colors.accentSoft,
    },
    muted: { marginTop: 2, color: colors.muted },
    subtle: { color: colors.subtle },
    actions: { flexDirection: 'row', gap: 8 },
    form: { gap: 16 },
    hint: { marginTop: 6, color: colors.muted },
    mapLabel: { marginBottom: 8, fontSize: 14, lineHeight: 18, color: colors.text },
    hoursText: { marginTop: 8 },
    footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  })
);
