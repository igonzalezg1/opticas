import { useT } from '../../../core/i18n/use-t';
import { Select } from '../select/select';
import { TextField } from '../text-field/text-field';

interface Props {
  label: string;
  value: string;
  /** Colonias del código postal; sin ellas el campo es de texto libre. */
  options: string[];
  onChange: (value: string) => void;
}

/** La colonia: se elige de las del código postal o, si no se conocen, se escribe. */
export function NeighborhoodField({ label, value, options, onChange }: Props) {
  const t = useT();
  if (options.length === 0) {
    return <TextField label={label} maxLength={120} value={value} onChangeText={onChange} />;
  }
  const all = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <Select
      label={label}
      placeholder={t('location.neighborhoodChoose')}
      value={value || null}
      options={all.map((option) => ({ value: option, label: option }))}
      onChange={onChange}
    />
  );
}
