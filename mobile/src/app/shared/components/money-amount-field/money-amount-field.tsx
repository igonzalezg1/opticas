import { useEffect, useState } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { parseNumber } from '../../../core/utils/sales';
import { TextField } from '../text-field/text-field';

interface Props {
  label?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  hint?: string;
  error?: string | false | null;
  integer?: boolean;
  allowNegative?: boolean;
  placeholder?: string;
  accessibilityLabel?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

const textOf = (value: number | null) => (value === null ? '' : String(value));

/** Campo numérico que deja teclear «12.» y «0.» sin que el valor lo reescriba a media captura. */
export function MoneyAmountField({
  label,
  value,
  onChange,
  hint,
  error,
  integer = false,
  allowNegative = false,
  placeholder,
  accessibilityLabel,
  containerStyle,
}: Props) {
  const [text, setText] = useState(textOf(value));

  useEffect(() => {
    setText((current) => (parseNumber(current) === value ? current : textOf(value)));
  }, [value]);

  return (
    <TextField
      label={label}
      hint={hint}
      error={error}
      containerStyle={containerStyle}
      accessibilityLabel={accessibilityLabel ?? label}
      placeholder={placeholder}
      keyboardType={
        integer ? 'number-pad' : allowNegative ? 'numbers-and-punctuation' : 'decimal-pad'
      }
      value={text}
      onChangeText={(next) => {
        setText(next);
        onChange(parseNumber(next));
      }}
    />
  );
}
