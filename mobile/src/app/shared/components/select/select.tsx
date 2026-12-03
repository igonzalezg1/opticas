import { useState } from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { colors } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';
import { Modal } from '../modal/modal';
import { styles } from './select.styles';

interface Option<T> {
  value: T;
  label: string;
}

interface Props<T> {
  /** Nombre del campo: se usa como etiqueta visible o, con `pill`, solo como título de la lista. */
  label: string;
  /** `null` muestra el `placeholder`. */
  value: T | null;
  placeholder?: string;
  /** Marca el campo y muestra el mensaje debajo. */
  error?: string | false | null;
  required?: boolean;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  /** Aspecto de filtro redondeado, sin etiqueta encima. */
  pill?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Select<T extends string | number>({
  label,
  value,
  placeholder,
  error,
  required,
  options,
  onChange,
  pill = false,
  style,
}: Props<T>) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <View style={style}>
      {pill ? null : (
        <AppText weight="medium" style={styles.label}>
          {label}
          {required ? <AppText style={styles.required}> *</AppText> : null}
        </AppText>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? ''}`}
        style={({ pressed }) => [
          styles.field,
          pill && styles.pill,
          !!error && styles.invalid,
          pressed && styles.fieldPressed,
        ]}
        onPress={() => setOpen(true)}
      >
        <AppText
          numberOfLines={1}
          style={[styles.value, pill && styles.pillValue, !selected && styles.placeholder]}
        >
          {selected?.label ?? placeholder ?? t('shared.select.placeholder')}
        </AppText>
        <Icon name="chevron-down" size={16} color={colors.muted} />
      </Pressable>
      {error ? (
        <AppText style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}

      <Modal open={open} title={label} onClose={() => setOpen(false)}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.option,
                active && styles.optionActive,
                pressed && !active && styles.optionPressed,
              ]}
              onPress={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              <AppText
                weight={active ? 'semibold' : 'regular'}
                style={active && styles.optionActiveText}
              >
                {option.label}
              </AppText>
              {active ? <Icon name="check" size={18} color={colors.accentText} /> : null}
            </Pressable>
          );
        })}
      </Modal>
    </View>
  );
}
