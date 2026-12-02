import { StyleProp, ViewStyle } from 'react-native';
import { t } from '../../../core/i18n/i18n';
import { TextField } from '../text-field/text-field';

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | false | null;
  containerStyle?: StyleProp<ViewStyle>;
}

/** Día `AAAA-MM-DD`: no hay selector de fechas nativo en la app, se captura con guiones. */
export function MoneyDayField({ label, value, onChange, error, containerStyle }: Props) {
  return (
    <TextField
      label={label}
      error={error}
      containerStyle={containerStyle}
      placeholder={t('inventory.movementsPage.dateHint')}
      keyboardType="numbers-and-punctuation"
      maxLength={10}
      autoCorrect={false}
      value={value}
      onChangeText={onChange}
    />
  );
}
