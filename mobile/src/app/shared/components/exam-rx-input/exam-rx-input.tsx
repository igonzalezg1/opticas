import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { Prescription } from '../../../core/models/clinic';
import {
  diopterInputText,
  MEASURES,
  parseDiopter,
  parseWholeNumber,
  prescriptionProblems,
  RxEye,
  RxField,
  RxMeasure,
  RxProblems,
  stepField,
  transposeCylinder,
} from '../../../core/utils/prescription';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Button } from '../button/button';
import { Select } from '../select/select';
import { TextField } from '../text-field/text-field';
import { ExamRxField } from './exam-rx-field';
import {
  EYES,
  prescriptionFromTexts,
  RxTexts,
  textsFromPrescription,
  toggleSignText,
} from './exam-rx-texts';

const PRISM_BASES = ['up', 'down', 'in', 'out'] as const;
const MAIN_FIELDS: readonly RxField[] = ['sphere', 'cylinder', 'axis', 'add'];
const MORE_FIELDS: readonly RxField[] = ['prism'];

interface Props {
  value: Prescription;
  onChange: (value: Prescription) => void;
  /** Solo esfera, cilindro, eje y adición (graduación anterior). */
  compact?: boolean;
  showMeasures?: boolean;
}

const isSigned = (field: RxField) => field === 'sphere' || field === 'cylinder';

/**
 * Captura de graduación OD/OI pensada para el teléfono: teclado numérico, botones de ±0.25
 * (mantener pulsado, de 1 en 1) y de signo, y transposición del cilindro.
 */
export function ExamRxInput({ value, onChange, compact = false, showMeasures = true }: Props) {
  const t = useT();
  const [texts, setTexts] = useState<RxTexts>(() => textsFromPrescription(value));

  useEffect(() => {
    setTexts((current) =>
      JSON.stringify(prescriptionFromTexts(current)) === JSON.stringify(value)
        ? current
        : textsFromPrescription(value)
    );
  }, [value]);

  const problems = useMemo<RxProblems>(() => {
    const found = prescriptionProblems(value);
    for (const [key, text] of Object.entries(texts)) {
      const field = key.split('.').pop();
      if (field === 'prismBase' || field === 'acuity' || text.trim() === '') continue;
      const parsed = field === 'axis' ? parseWholeNumber(text) : parseDiopter(text);
      if (Number.isNaN(parsed)) found[key] = 'format';
    }
    return found;
  }, [value, texts]);

  const problemList = Object.entries(problems).map(([key, code]) => {
    const [first, second] = key.split('.');
    const label =
      second === undefined
        ? t(`exams.rx.measures.${first}`)
        : `${t(`exams.rx.eyes.${first}`)} · ${t(`exams.rx.fields.${second}`)}`;
    return t(`exams.rx.problems.${code}`, { field: label });
  });

  const setText = (key: string, text: string) => {
    const next = { ...texts, [key]: text };
    setTexts(next);
    onChange(prescriptionFromTexts(next));
  };

  const step = (eye: RxEye, field: RxField, direction: 1 | -1, big: boolean) => {
    const key = `${eye}.${field}`;
    const text = texts[key] ?? '';
    const parsed = field === 'axis' ? parseWholeNumber(text) : parseDiopter(text);
    const next = stepField(field, Number.isNaN(parsed) ? null : parsed, direction, big);
    const formatted =
      next === null
        ? ''
        : field === 'axis' || field === 'prism'
        ? String(next)
        : diopterInputText(next);
    setText(key, formatted);
  };

  const normalize = (eye: RxEye, field: RxField) => {
    const key = `${eye}.${field}`;
    if (field === 'axis' || field === 'prism') return;
    const parsed = parseDiopter(texts[key] ?? '');
    if (parsed !== null && !Number.isNaN(parsed)) setText(key, diopterInputText(parsed));
  };

  const transpose = (eye: RxEye) => {
    const next = { ...value, [eye]: transposeCylinder(value[eye]) };
    setTexts(textsFromPrescription(next));
    onChange(next);
  };

  const canTranspose = (eye: RxEye) => !!value[eye].cylinder && value[eye].axis !== null;
  const fields = compact ? MAIN_FIELDS : [...MAIN_FIELDS, ...MORE_FIELDS];

  return (
    <View style={styles.box} accessibilityLabel={t('exams.rx.groupLabel')}>
      {EYES.map((eye) => (
        <View key={eye} style={styles.eye}>
          <View style={styles.eyeHead}>
            <AppText weight="bold">{t(`exams.rx.eyeNames.${eye}`)}</AppText>
            {canTranspose(eye) ? (
              <Button
                size="sm"
                variant="ghost"
                label={t('exams.rx.transpose', { eye: t(`exams.rx.eyes.${eye}`) })}
                onPress={() => transpose(eye)}
              />
            ) : null}
          </View>
          {fields.map((field) => (
            <ExamRxField
              key={field}
              label={t(`exams.rx.fields.${field}`)}
              eyeLabel={t(`exams.rx.eyes.${eye}`)}
              text={texts[`${eye}.${field}`] ?? ''}
              signed={isSigned(field)}
              keyboard={field === 'axis' ? 'number-pad' : 'decimal-pad'}
              invalid={problems[`${eye}.${field}`] !== undefined}
              onChangeText={(text) => setText(`${eye}.${field}`, text)}
              onBlur={() => normalize(eye, field)}
              onStep={(direction, big) => step(eye, field, direction, big)}
              onToggleSign={() =>
                setText(`${eye}.${field}`, toggleSignText(texts[`${eye}.${field}`] ?? ''))
              }
            />
          ))}
          {compact ? null : (
            <>
              <Select
                label={`${t('exams.rx.fields.prismBase')} ${t(`exams.rx.eyes.${eye}`)}`}
                value={texts[`${eye}.prismBase`] ?? ''}
                options={[
                  { value: '', label: t('exams.rx.noBase') },
                  ...PRISM_BASES.map((base) => ({
                    value: base,
                    label: t(`exams.rx.bases.${base}`),
                  })),
                ]}
                onChange={(base) => setText(`${eye}.prismBase`, base)}
              />
              <TextField
                label={`${t('exams.rx.fields.acuity')} ${t(`exams.rx.eyes.${eye}`)}`}
                placeholder="20/20"
                maxLength={20}
                autoCapitalize="none"
                autoCorrect={false}
                value={texts[`${eye}.acuity`] ?? ''}
                onChangeText={(text) => setText(`${eye}.acuity`, text)}
              />
            </>
          )}
        </View>
      ))}
      {showMeasures ? (
        <View style={styles.measures}>
          <AppText variant="overline" style={styles.muted}>
            {t('exams.rx.measuresTitle')}
          </AppText>
          <View style={styles.grid}>
            {MEASURES.map((key: RxMeasure) => (
              <TextField
                key={key}
                containerStyle={styles.cell}
                label={`${t(`exams.rx.measures.${key}`)} (mm)`}
                keyboardType="decimal-pad"
                maxLength={5}
                value={texts[key] ?? ''}
                invalid={problems[key] !== undefined}
                onChangeText={(text) => setText(key, text)}
              />
            ))}
          </View>
        </View>
      ) : null}
      {problemList.length ? (
        <View style={styles.problems} accessibilityRole="alert">
          {problemList.map((problem) => (
            <AppText key={problem} variant="small" style={styles.problem}>
              {problem}
            </AppText>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 16 },
    eye: {
      gap: 10,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 12,
    },
    eyeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    measures: { gap: 8 },
    muted: { color: colors.muted },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    cell: { width: '47%', flexGrow: 1 },
    problems: {
      gap: 4,
      borderRadius: radius.md,
      backgroundColor: colors.dangerSoft,
      padding: 12,
    },
    problem: { color: colors.dangerText },
  })
);
