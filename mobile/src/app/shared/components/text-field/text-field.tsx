import { ComponentRef, ReactNode, Ref, useState } from 'react';
import { StyleProp, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { colors, paletteMode } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';
import { styles } from './text-field.styles';

interface Props extends TextInputProps {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  label?: string;
  /** Texto de ayuda junto a la etiqueta, como "(opcional)". */
  hint?: string;
  error?: string | false | null;
  invalid?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  /** Marca la etiqueta con un asterisco. */
  required?: boolean;
  /** Ícono dentro del campo, a la izquierda. */
  icon?: string;
  /** Elemento dentro del campo, a la derecha (p. ej. mostrar u ocultar la contraseña). */
  trailing?: ReactNode;
}

/** Input con etiqueta visible arriba, error debajo y anillo de foco. */
export function TextField({
  label,
  hint,
  error,
  invalid,
  containerStyle,
  required,
  icon,
  trailing,
  style,
  multiline,
  onFocus,
  onBlur,
  ...rest
}: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={containerStyle}>
      {label ? (
        <AppText weight="medium" style={styles.label}>
          {label}
          {required ? <AppText style={styles.required}> *</AppText> : null}
          {hint ? <AppText style={styles.hint}> {hint}</AppText> : null}
        </AppText>
      ) : null}
      <View style={[styles.ring, focused && !(invalid || !!error) && styles.ringFocused]}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.subtle}
          selectionColor={colors.accent}
          keyboardAppearance={paletteMode()}
          multiline={multiline}
          {...rest}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            styles.field,
            multiline && styles.multiline,
            focused && styles.focused,
            (invalid || !!error) && styles.invalid,
            icon ? styles.withIcon : null,
            trailing ? styles.withTrailing : null,
            style,
          ]}
        />
        {icon ? (
          <View style={styles.icon} pointerEvents="none">
            <Icon name={icon} size={20} color={focused ? colors.text : colors.subtle} />
          </View>
        ) : null}
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      </View>
      {error ? (
        <AppText style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

/** Alias con el nombre del sistema de diseño. */
export const Input = TextField;
