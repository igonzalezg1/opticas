import { StyleProp, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../../theme';
import { IconDefinition, IconName, ICONS } from './icons.data';

interface Props {
  /** Acepta `string` porque el ícono de cada servicio viene de la base de datos. */
  name: IconName | (string & {});
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export function Icon({ name, size = 20, color = colors.text, style }: Props) {
  const icon = (ICONS as Record<string, IconDefinition>)[name] ?? ICONS.sparkles;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={icon.solid ? color : 'none'}
      stroke={icon.solid ? undefined : color}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {icon.paths.map((path, index) => (
        <Path
          key={index}
          d={path.d}
          fillRule={path.evenodd ? 'evenodd' : undefined}
          clipRule={path.evenodd ? 'evenodd' : undefined}
        />
      ))}
    </Svg>
  );
}
