import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { t } from '../../../core/i18n/i18n';
import { PatientOption } from '../../../core/models/money';
import { moneyApi } from '../../../core/services/money-api';
import { useToasts } from '../../../core/services/toast';
import { INVOICING_ENABLED } from '../../../core/utils/features';
import { apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { formatPhone, normalizePhone } from '../../../core/utils/mexico';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Checkbox } from '../checkbox/checkbox';
import { ErrorNote } from '../error-note/error-note';
import { TextField } from '../text-field/text-field';

interface Props {
  patient: PatientOption | null;
  onChange: (patient: PatientOption | null) => void;
  prefill?: { name: string; phone: string } | null;
  disabled?: boolean;
}

/** Elige al paciente de una venta: busca por nombre o teléfono y da de alta uno con lo mínimo. */
export function SalePatientPicker({ patient, onChange, prefill, disabled = false }: Props) {
  const toasts = useToasts();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PatientOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '', acceptPrivacy: true });
  const generation = useRef(0);

  useEffect(() => {
    const text = query.trim();
    const current = ++generation.current;
    if (text.length < 2) {
      setResults([]);
      setSearched(false);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(() => {
      moneyApi
        .patients(text)
        .then((page) => {
          if (current !== generation.current) return;
          setResults(page.items);
          setSearched(true);
        })
        .catch((reason: unknown) => {
          if (current === generation.current) setError(apiErrorMessage(reason));
        })
        .finally(() => {
          if (current === generation.current) setSearching(false);
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const phoneValid = !form.phone.trim() || normalizePhone(form.phone) !== null;

  const choose = (option: PatientOption) => {
    onChange(option);
    setQuery('');
    setResults([]);
    setSearched(false);
    setCreating(false);
  };

  const openCreate = () => {
    const typed = query.trim();
    const [first = '', ...rest] = (prefill?.name ?? typed).split(/\s+/);
    setForm({
      firstName: /\d/.test(first) ? '' : first,
      lastName: rest.join(' '),
      phone: prefill?.phone ?? normalizePhone(typed) ?? '',
      acceptPrivacy: true,
    });
    setError('');
    setCreating(true);
  };

  const create = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const phone = normalizePhone(form.phone);
      const created = await moneyApi.createPatient({
        firstName: form.firstName.trim(),
        ...(form.lastName.trim() ? { lastName: form.lastName.trim() } : {}),
        ...(phone ? { phone } : {}),
        ...(form.acceptPrivacy ? { acceptPrivacy: true } : {}),
      });
      toasts.success(t('sales.pos.patient.created'));
      choose(created);
    } catch (reason) {
      setError(
        apiErrorCode(reason) === 'PHONE_TAKEN'
          ? t('sales.pos.patient.duplicate')
          : apiErrorMessage(reason)
      );
    } finally {
      setSaving(false);
    }
  };

  if (patient) {
    return (
      <View style={styles.chosen}>
        <View style={styles.chosenText}>
          <AppText weight="semibold" numberOfLines={1}>
            {patient.fullName}
          </AppText>
          <View style={styles.inline}>
            {patient.phone ? (
              <AppText variant="small" style={styles.muted}>
                {formatPhone(patient.phone)}
              </AppText>
            ) : null}
            {INVOICING_ENABLED && patient.fiscal ? (
              <Badge tone="neutral" label={t('sales.pos.patient.fiscal')} />
            ) : null}
          </View>
        </View>
        {!disabled ? (
          <Button
            size="sm"
            variant="secondary"
            label={t('sales.pos.patient.change')}
            onPress={() => onChange(null)}
          />
        ) : null}
      </View>
    );
  }

  if (creating) {
    return (
      <View style={styles.form}>
        <AppText weight="semibold">{t('sales.pos.patient.quickTitle')}</AppText>
        <TextField
          label={t('sales.pos.patient.firstName')}
          maxLength={60}
          autoCapitalize="words"
          value={form.firstName}
          onChangeText={(firstName) => setForm({ ...form, firstName })}
        />
        <TextField
          label={t('sales.pos.patient.lastName')}
          maxLength={80}
          autoCapitalize="words"
          value={form.lastName}
          onChangeText={(lastName) => setForm({ ...form, lastName })}
        />
        <TextField
          label={t('sales.pos.patient.phone')}
          keyboardType="phone-pad"
          invalid={!phoneValid}
          value={form.phone}
          onChangeText={(phone) => setForm({ ...form, phone })}
        />
        <Checkbox
          label={t('sales.pos.patient.privacy')}
          checked={form.acceptPrivacy}
          onChange={(acceptPrivacy) => setForm({ ...form, acceptPrivacy })}
        />
        <ErrorNote message={error} />
        <View style={styles.actions}>
          <Button
            size="sm"
            variant="dark"
            label={t('sales.pos.patient.create')}
            disabled={saving || form.firstName.trim().length < 2 || !phoneValid}
            onPress={create}
          />
          <Button
            size="sm"
            variant="ghost"
            label={t('common.cancel')}
            onPress={() => setCreating(false)}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.form}>
      <TextField
        label={t('sales.pos.patient.searchLabel')}
        icon="magnifying-glass"
        placeholder={t('sales.pos.patient.search')}
        editable={!disabled}
        autoCorrect={false}
        returnKeyType="search"
        value={query}
        onChangeText={setQuery}
      />
      <AppText variant="small" style={styles.muted}>
        {t('sales.pos.patient.hint')}
      </AppText>
      <ErrorNote message={error} />
      {results.map((option) => (
        <Pressable
          key={option.id}
          accessibilityRole="button"
          accessibilityLabel={option.fullName}
          onPress={() => choose(option)}
          style={({ pressed }) => [styles.result, pressed && styles.pressed]}
        >
          <AppText weight="semibold" numberOfLines={1}>
            {option.fullName}
          </AppText>
          <AppText variant="small" numberOfLines={1} style={styles.muted}>
            {option.phone ? formatPhone(option.phone) : option.email ?? ''}
          </AppText>
        </Pressable>
      ))}
      {searched && !results.length && !searching ? (
        <AppText style={styles.muted}>{t('sales.pos.patient.empty')}</AppText>
      ) : null}
      {!disabled ? (
        <Button
          size="sm"
          variant="secondary"
          icon="user-plus"
          label={t('sales.pos.patient.quickAdd')}
          onPress={openCreate}
        />
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    chosen: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    chosenText: { flex: 1, gap: 2 },
    inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    form: { gap: 12 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    result: {
      minHeight: 56,
      justifyContent: 'center',
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    pressed: { backgroundColor: colors.surface },
    muted: { color: colors.muted },
  })
);
