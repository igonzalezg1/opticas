import { useEffect, useState } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { AppText } from '../app-text/app-text';
import { TextField } from '../text-field/text-field';

interface Props {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  /** Admite signo negativo: usa el teclado que trae el signo menos. */
  signed?: boolean;
  integer?: boolean;
  suffix?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

const parse = (text: string): number | null => {
  const clean = text.trim().replace(',', '.').replace('−', '-');
  if (clean === '' || !/^-?(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
  return Number(clean);
};

/** Campo numérico que entrega `number | null`; el texto a medias (`-`, `1.`) no se pierde. */
export function ExamNumberField({
  label,
  value,
  onChange,
  signed = false,
  integer = false,
  suffix,
  containerStyle,
}: Props) {
  const [text, setText] = useState(value === null ? '' : String(value));

  useEffect(() => {
    setText((current) =>
      parse(current) === value ? current : value === null ? '' : String(value)
    );
  }, [value]);

  return (
    <TextField
      label={label}
      containerStyle={containerStyle}
      keyboardType={signed ? 'numbers-and-punctuation' : integer ? 'number-pad' : 'decimal-pad'}
      maxLength={8}
      autoCorrect={false}
      value={text}
      onChangeText={(next) => {
        setText(next);
        onChange(parse(next));
      }}
      trailing={suffix ? <AppText>{suffix}</AppText> : undefined}
    />
  );
}
