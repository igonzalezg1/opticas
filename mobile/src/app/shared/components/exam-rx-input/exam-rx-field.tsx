import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { colors, control, fonts, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';

interface Props {
  label: string;
  eyeLabel: string;
  text: string;
  /** Con signo editable (esfera y cilindro): agrega el botón ±. */
  signed?: boolean;
  keyboard: 'decimal-pad' | 'number-pad';
  invalid?: boolean;
  placeholder?: string;
  onChangeText: (text: string) => void;
  onBlur: () => void;
  onStep: (direction: 1 | -1, big: boolean) => void;
  onToggleSign?: () => void;
}

/** Una medida de la graduación: campo numérico con botones de menos, más y signo. */
export function ExamRxField({
  label,
  eyeLabel,
  text,
  signed = false,
  keyboard,
  invalid = false,
  placeholder,
  onChangeText,
  onBlur,
  onStep,
  onToggleSign,
}: Props) {
  const t = useT();
  const name = `${label} ${eyeLabel}`;
  return (
    <View style={styles.row}>
      <AppText weight="medium" style={styles.label}>
        {label}
      </AppText>
      <View style={styles.controls}>
        <StepButton
          icon="minus"
          label={t('exams.rx.stepDown', { field: name })}
          onPress={(big) => onStep(-1, big)}
        />
        <TextInput
          accessibilityLabel={name}
          style={[styles.input, invalid && styles.invalid]}
          value={text}
          placeholder={placeholder}
          placeholderTextColor={colors.subtle}
          selectionColor={colors.accent}
          keyboardType={keyboard}
          maxLength={7}
          autoCorrect={false}
          selectTextOnFocus
          onChangeText={onChangeText}
          onEndEditing={onBlur}
        />
        <StepButton
          icon="plus"
          label={t('exams.rx.stepUp', { field: name })}
          onPress={(big) => onStep(1, big)}
        />
        {signed ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('exams.rx.toggleSign', { field: name })}
            style={({ pressed }) => [styles.button, styles.sign, pressed && styles.pressed]}
            onPress={onToggleSign}
          >
            <AppText weight="bold" style={styles.signText}>
              +/−
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function StepButton({
  icon,
  label,
  onPress,
}: {
  icon: string;
  label: string;
  onPress: (big: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      onPress={() => onPress(false)}
      onLongPress={() => onPress(true)}
    >
      <Icon name={icon} size={18} color={colors.text} />
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    label: { width: 74 },
    controls: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
    button: {
      width: 44,
      height: control.input,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    pressed: { opacity: 0.6 },
    sign: { width: 48 },
    signText: { fontSize: 13, color: colors.text },
    input: {
      flex: 1,
      minWidth: 0,
      height: control.input,
      textAlign: 'center',
      fontFamily: fonts.semibold,
      fontSize: 18,
      fontVariant: ['tabular-nums'],
      color: colors.text,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
      paddingHorizontal: 4,
    },
    invalid: { borderColor: colors.danger },
  })
);
