import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { Patient } from '../../../core/models/clinic';
import { MexicoState } from '../../../core/models/models';
import { api } from '../../../core/services/api';
import { clinicApi } from '../../../core/services/clinic-api';
import { deviceToday } from '../../../core/utils/calendar';
import { INVOICING_ENABLED } from '../../../core/utils/features';
import { calendarDate } from '../../../core/utils/dates';
import { apiErrorBody, apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { addressFromPostalCode, cleanPostalCode, isPostalCode } from '../../../core/utils/postal';
import { colors, radius, themed } from '../../theme';
import { NeighborhoodField } from '../address-fields/neighborhood-field';
import { usePostalCode } from '../address-fields/use-postal-code';
import { AppText } from '../app-text/app-text';
import { Button } from '../button/button';
import { Checkbox } from '../checkbox/checkbox';
import { ErrorNote } from '../error-note/error-note';
import { Select } from '../select/select';
import { TextField } from '../text-field/text-field';
import {
  emptyPatientForm,
  GENDERS,
  maskBirthDate,
  PatientFormMode,
  patientFormErrors,
  patientFormFrom,
  patientFormPayload,
  PatientFormState,
  SOURCES,
} from './patient-form-state';

interface Props {
  patient?: Patient | null;
  mode?: PatientFormMode;
  onSaved: (patient: Patient) => void;
  onCancel: () => void;
  /** Abre al paciente que ya tiene el teléfono (error `PHONE_TAKEN`). */
  onOpenPatient: (patientId: number) => void;
}

/**
 * Alta y edición de pacientes. `mode` elige qué secciones se capturan: todas (alta), solo los
 * datos o solo los antecedentes (pestañas de la ficha).
 */
export function PatientForm({
  patient = null,
  mode = 'all',
  onSaved,
  onCancel,
  onOpenPatient,
}: Props) {
  const t = useT();
  const [form, setForm] = useState<PatientFormState>(() =>
    patient ? patientFormFrom(patient) : emptyPatientForm()
  );
  const [states, setStates] = useState<MexicoState[]>([]);
  const postal = usePostalCode();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [phoneTakenId, setPhoneTakenId] = useState<number | null>(null);
  const showData = mode !== 'history';
  const showHistory = mode !== 'data';

  useEffect(() => {
    api
      .states()
      .then(setStates)
      .catch(() => setStates([]));
  }, []);

  const savedPostalCode = patient?.postalCode ?? '';
  const loadNeighborhoods = postal.lookUp;
  useEffect(() => {
    if (isPostalCode(savedPostalCode)) loadNeighborhoods(savedPostalCode, true);
  }, [savedPostalCode, loadNeighborhoods]);

  const onPostalCode = async (raw: string) => {
    const code = cleanPostalCode(raw);
    setForm((current) => ({ ...current, postalCode: code }));
    if (!isPostalCode(code)) {
      postal.reset();
      return;
    }
    const info = await postal.lookUp(code);
    if (info) setForm((current) => ({ ...current, ...addressFromPostalCode(current, info) }));
  };

  const set = <K extends keyof PatientFormState>(key: K, value: PatientFormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const setHistory = <K extends keyof PatientFormState['history']>(
    key: K,
    value: PatientFormState['history'][K]
  ) => setForm((current) => ({ ...current, history: { ...current.history, [key]: value } }));
  const setFiscal = (key: keyof PatientFormState['fiscal'], value: string) =>
    setForm((current) => ({ ...current, fiscal: { ...current.fiscal, [key]: value } }));

  const save = async (allowDuplicate = false) => {
    if (saving) return;
    const found = patientFormErrors(form, mode, deviceToday());
    setErrors(found);
    setError('');
    setPhoneTakenId(null);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const payload = patientFormPayload(form, mode, patient, allowDuplicate);
      const saved = patient
        ? await clinicApi.updatePatient(patient.id, payload)
        : await clinicApi.createPatient(payload);
      onSaved(saved);
    } catch (reason) {
      if (apiErrorCode(reason) === 'PHONE_TAKEN') {
        setPhoneTakenId(apiErrorBody<{ patientId: number }>(reason)?.patientId ?? null);
      } else {
        setError(apiErrorMessage(reason));
      }
    } finally {
      setSaving(false);
    }
  };

  const privacyDate = patient?.privacyAcceptedAt ?? null;

  return (
    <View style={styles.form}>
      {showData ? (
        <>
          <Section title={t('patients.form.sections.personal')}>
            <TextField
              label={t('patients.form.firstName')}
              required
              maxLength={80}
              autoCapitalize="words"
              autoComplete="given-name"
              value={form.firstName}
              error={errors.firstName}
              onChangeText={(value) => set('firstName', value)}
            />
            <TextField
              label={t('patients.form.lastName')}
              maxLength={120}
              autoCapitalize="words"
              autoComplete="family-name"
              value={form.lastName}
              onChangeText={(value) => set('lastName', value)}
            />
            <TextField
              label={t('patients.form.birthDate')}
              placeholder={t('patients.form.birthDateHint')}
              keyboardType="number-pad"
              maxLength={10}
              value={form.birthDate}
              error={errors.birthDate}
              onChangeText={(value) => set('birthDate', maskBirthDate(value))}
            />
            <Select
              label={t('patients.form.gender')}
              value={form.gender}
              options={[
                { value: '', label: t('patients.form.genderNone') },
                ...GENDERS.map((gender) => ({
                  value: gender,
                  label: t(`patients.gender.${gender}`),
                })),
              ]}
              onChange={(value) => set('gender', value)}
            />
            <TextField
              label={t('patients.form.occupation')}
              maxLength={120}
              value={form.occupation}
              onChangeText={(value) => set('occupation', value)}
            />
          </Section>

          <Section title={t('patients.form.sections.contact')}>
            <TextField
              label={t('patients.form.phone')}
              keyboardType="phone-pad"
              autoComplete="tel"
              maxLength={20}
              value={form.phone}
              error={errors.phone}
              onChangeText={(value) => set('phone', value)}
            />
            {errors.phone ? null : (
              <AppText variant="small" style={styles.muted}>
                {t('patients.form.phoneHint')}
              </AppText>
            )}
            <TextField
              label={t('patients.form.email')}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              maxLength={160}
              value={form.email}
              error={errors.email}
              onChangeText={(value) => set('email', value)}
            />
            {phoneTakenId !== null ? (
              <View style={styles.taken} accessibilityRole="alert">
                <AppText weight="semibold">{t('patients.form.phoneTaken.title')}</AppText>
                <AppText>{t('patients.form.phoneTaken.body')}</AppText>
                <View style={styles.takenActions}>
                  <Button
                    size="sm"
                    variant="secondary"
                    label={t('patients.form.phoneTaken.open')}
                    onPress={() => onOpenPatient(phoneTakenId)}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    label={t('patients.form.phoneTaken.createAnyway')}
                    disabled={saving}
                    onPress={() => save(true)}
                  />
                </View>
              </View>
            ) : null}
          </Section>

          <Section title={t('patients.form.sections.address')}>
            <TextField
              label={t('patients.form.street')}
              maxLength={160}
              value={form.street}
              onChangeText={(value) => set('street', value)}
            />
            <View>
              <TextField
                label={t('patients.form.postalCode')}
                keyboardType="number-pad"
                maxLength={5}
                autoComplete="postal-code"
                value={form.postalCode}
                error={errors.postalCode}
                onChangeText={onPostalCode}
              />
              {errors.postalCode ? null : (
                <AppText variant="small" style={styles.postalHint}>
                  {postal.note || t('location.postalHint')}
                </AppText>
              )}
            </View>
            <NeighborhoodField
              label={t('patients.form.neighborhood')}
              value={form.neighborhood}
              options={postal.neighborhoods}
              onChange={(value) => set('neighborhood', value)}
            />
            <Select
              label={t('patients.form.state')}
              placeholder={t('patients.form.stateChoose')}
              value={form.state || null}
              options={states.map((state) => ({ value: state.code, label: state.name }))}
              onChange={(value) => set('state', value)}
            />
            <TextField
              label={t('patients.form.city')}
              maxLength={120}
              value={form.city}
              onChangeText={(value) => set('city', value)}
            />
          </Section>

          <Section title={t('patients.form.sections.other')}>
            <Select
              label={t('patients.form.source')}
              value={form.source}
              options={SOURCES.map((source) => ({
                value: source,
                label: t(`patients.source.${source}`),
              }))}
              onChange={(value) => set('source', value)}
            />
            <TextField
              label={t('patients.form.notes')}
              multiline
              maxLength={2000}
              value={form.notes}
              onChangeText={(value) => set('notes', value)}
            />
            {INVOICING_ENABLED ? (
              <Checkbox
                label={t('patients.form.fiscalToggle')}
                hint={t('patients.form.fiscalHint')}
                checked={form.withFiscal}
                onChange={(value) => set('withFiscal', value)}
              />
            ) : null}
            {INVOICING_ENABLED && form.withFiscal ? (
              <>
                <TextField
                  label={t('patients.form.fiscal.rfc')}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={13}
                  value={form.fiscal.rfc}
                  onChangeText={(value) => setFiscal('rfc', value)}
                />
                <TextField
                  label={t('patients.form.fiscal.legalName')}
                  maxLength={200}
                  value={form.fiscal.legalName}
                  onChangeText={(value) => setFiscal('legalName', value)}
                />
                <TextField
                  label={t('patients.form.fiscal.taxRegime')}
                  placeholder="612"
                  keyboardType="number-pad"
                  maxLength={3}
                  value={form.fiscal.taxRegime}
                  onChangeText={(value) => setFiscal('taxRegime', value)}
                />
                <TextField
                  label={t('patients.form.fiscal.cfdiUse')}
                  placeholder="D01"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={3}
                  value={form.fiscal.cfdiUse}
                  onChangeText={(value) => setFiscal('cfdiUse', value)}
                />
                <TextField
                  label={t('patients.form.fiscal.postalCode')}
                  keyboardType="number-pad"
                  maxLength={5}
                  value={form.fiscal.postalCode}
                  error={errors.fiscal}
                  onChangeText={(value) => setFiscal('postalCode', value)}
                />
              </>
            ) : null}
          </Section>

          <Section title={t('patients.form.sections.consent')}>
            {privacyDate ? (
              <View style={styles.accepted}>
                <AppText style={styles.acceptedText}>
                  {t('patients.form.privacyAccepted', {
                    date: calendarDate(privacyDate.slice(0, 10)),
                  })}
                </AppText>
              </View>
            ) : (
              <Checkbox
                label={t('patients.form.acceptPrivacy')}
                hint={t('patients.form.acceptPrivacyHint')}
                checked={form.acceptPrivacy}
                onChange={(value) => set('acceptPrivacy', value)}
              />
            )}
            <Checkbox
              label={t('patients.form.marketingConsent')}
              hint={t('patients.form.marketingConsentHint')}
              checked={form.marketingConsent}
              onChange={(value) => set('marketingConsent', value)}
            />
          </Section>
        </>
      ) : null}

      {showHistory ? (
        <Section title={t('patients.form.sections.conditions')}>
          {(
            [
              'diabetes',
              'hypertension',
              'glaucoma',
              'cataracts',
              'usesGlasses',
              'usesContactLenses',
            ] as const
          ).map((key) => (
            <Checkbox
              key={key}
              label={t(`patients.form.history.${key}`)}
              checked={form.history[key]}
              onChange={(value) => setHistory(key, value)}
            />
          ))}
          <TextField
            label={t('patients.form.history.screenHours')}
            keyboardType="decimal-pad"
            maxLength={4}
            value={form.history.screenHours}
            onChangeText={(value) => setHistory('screenHours', value)}
          />
          <TextField
            label={t('patients.form.history.allergies')}
            maxLength={500}
            value={form.history.allergies}
            onChangeText={(value) => setHistory('allergies', value)}
          />
          <TextField
            label={t('patients.form.history.medications')}
            maxLength={500}
            value={form.history.medications}
            onChangeText={(value) => setHistory('medications', value)}
          />
          <TextField
            label={t('patients.form.history.eyeSurgeries')}
            maxLength={500}
            value={form.history.eyeSurgeries}
            onChangeText={(value) => setHistory('eyeSurgeries', value)}
          />
          <TextField
            label={t('patients.form.history.familyHistory')}
            maxLength={500}
            value={form.history.familyHistory}
            onChangeText={(value) => setHistory('familyHistory', value)}
          />
          <TextField
            label={t('patients.form.history.notes')}
            multiline
            maxLength={1000}
            value={form.history.notes}
            onChangeText={(value) => setHistory('notes', value)}
          />
        </Section>
      ) : null}

      <ErrorNote message={error} />
      <View style={styles.actions}>
        <Button
          label={saving ? t('common.saving') : t(patient ? 'common.save' : 'patients.form.create')}
          disabled={saving}
          onPress={() => save()}
        />
        <Button label={t('common.cancel')} variant="ghost" onPress={onCancel} />
      </View>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="h3" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    postalHint: { marginTop: 6, color: colors.muted },
    form: { gap: 28 },
    section: { gap: 14 },
    muted: { color: colors.muted, marginTop: -6 },
    taken: {
      gap: 8,
      borderRadius: radius.md,
      backgroundColor: colors.warningSoft,
      padding: 14,
    },
    takenActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    accepted: { borderRadius: radius.md, backgroundColor: colors.successSoft, padding: 14 },
    acceptedText: { color: colors.successText },
    actions: { gap: 8 },
  })
);
